import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VERSION } from '@shared/constants';
import type { Agent, HookReply, Snapshot } from '@shared/protocol';
import { accountName, api, ensureHub, hubPort, hubUp, hubUrl } from './client';
import { findClaudePid } from './proc';
import { ensureToken } from './store';

const CLI = fileURLToPath(import.meta.url);
const HOOK_EVENTS = ['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'Stop', 'Notification', 'SessionEnd'] as const;

const out = (s: string) => process.stdout.write(s + '\n');
const q = (s: string) => `"${s.replaceAll('"', '\\"')}"`;

async function runHub() {
  const { Hub } = await import('./hub');
  const hub = new Hub(hubPort());
  try {
    await hub.listen();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      // Another session's hub won the race (or one is already running): fine.
      if (await hubUp()) process.exit(0);
      console.error(`[kalhub] port ${hubPort()} is taken by something else. Set KALHUB_PORT to use another.`);
      process.exit(1);
    }
    throw err;
  }
  console.error(`[kalhub hub] listening on ${hubUrl()} (data in ${hub.store.dir})`);
  const stop = () => {
    hub.close();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

/**
 * `kalhub hook <Event>`: Claude Code hook. Reports the event to the hub and,
 * for UserPromptSubmit, attaches messages the channel didn't deliver. Always
 * exits 0: exit 2 would block the user's prompt.
 */
async function runHook(event: string) {
  try {
    let input: Record<string, unknown> = {};
    try {
      input = JSON.parse(readFileSync(0, 'utf8'));
    } catch {
      /* no stdin */
    }
    const name = event || String(input.hook_event_name ?? '');
    // A session starting brings the hub up; other events only report if it's there.
    const up = name === 'SessionStart' ? await ensureHub() : await hubUp(400);
    if (!up) return;
    const reply = await api<HookReply>(
      'POST',
      '/api/hooks',
      { event: name, claudePid: findClaudePid(), account: accountName(), input },
      1500,
    );
    if (name === 'UserPromptSubmit' && reply.context) {
      out(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: reply.context } }));
    }
  } catch (err) {
    console.error('[kalhub hook]', (err as Error).message);
  }
}

function readJson(file: string): Record<string, any> {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return {};
  }
}

/** `kalhub init`: register the MCP server (user scope) and hooks for one Claude account. */
function runInit(args: string[]) {
  const i = args.indexOf('--config-dir');
  const custom = i >= 0 ? args[i + 1] : process.env.CLAUDE_CONFIG_DIR;
  const configDir = resolve(custom || join(homedir(), '.claude'));
  // Absolute paths: hooks and MCP servers run without your shell's PATH setup
  // (nvm etc.). Re-run init after upgrading Node.
  const base = `${q(process.execPath)} ${q(CLI)}`;
  const env = { ...process.env, ...(custom ? { CLAUDE_CONFIG_DIR: configDir } : {}) };

  // 1. MCP server at user scope, so every project in this account has it.
  spawnSync('claude', ['mcp', 'remove', '--scope', 'user', 'kalhub'], { env, stdio: 'ignore' });
  const add = spawnSync('claude', ['mcp', 'add', '--scope', 'user', 'kalhub', '--', process.execPath, CLI, 'serve'], {
    env,
    encoding: 'utf8',
  });
  const mcpOk = add.status === 0;

  // 2. Hooks + tool permission in this account's settings.json.
  mkdirSync(configDir, { recursive: true });
  const settingsFile = join(configDir, 'settings.json');
  const settings = readJson(settingsFile);
  settings.hooks ??= {};
  // Ours: a "… hook <Event>" command run from a kalhub install (re-running init replaces it).
  const ours = (h: { command?: string }) => /kalhub/i.test(String(h.command ?? '')) && / hook \w+$/.test(String(h.command ?? ''));
  for (const event of HOOK_EVENTS) {
    const groups: { matcher?: string; hooks: { type: string; command: string; timeout?: number }[] }[] = (settings.hooks[event] ??= []);
    for (const g of groups) g.hooks = (g.hooks ?? []).filter((h) => !ours(h));
    settings.hooks[event] = groups.filter((g) => g.hooks.length > 0);
    settings.hooks[event].push({
      ...(event === 'PreToolUse' || event === 'PostToolUse' ? { matcher: '*' } : {}),
      hooks: [{ type: 'command', command: `${base} hook ${event}`, timeout: event === 'SessionStart' ? 10 : 5 }],
    });
  }
  settings.permissions ??= {};
  settings.permissions.allow ??= [];
  if (!settings.permissions.allow.includes('mcp__kalhub')) settings.permissions.allow.push('mcp__kalhub');
  writeFileSync(settingsFile, JSON.stringify(settings, null, 2) + '\n');

  out(`KalHub ${VERSION} set up for ${configDir}`);
  out(`  hooks + permission: ${settingsFile}`);
  if (mcpOk) out('  MCP server: registered at user scope as "kalhub"');
  else {
    out('  MCP server: could not run `claude mcp add` (is `claude` on your PATH?). Run this yourself:');
    out(`    ${custom ? `CLAUDE_CONFIG_DIR=${q(configDir)} ` : ''}claude mcp add --scope user kalhub -- ${base} serve`);
    if (add.stderr) out(`    (${add.stderr.trim().split('\n')[0]})`);
  }
  out('');
  out('Start Claude Code with the channel enabled so messages arrive live:');
  out('  claude --dangerously-load-development-channels server:kalhub');
  out('Then open the dashboard:  kalhub dashboard');
  out('Run init once per Claude account, e.g. CLAUDE_CONFIG_DIR=~/.claude-work kalhub init');
}

function openBrowser(url: string) {
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    spawn(cmd, args, { detached: true, stdio: 'ignore' }).unref();
  } catch {
    /* printed below anyway */
  }
}

async function runDashboard(args: string[]) {
  if (!(await ensureHub())) {
    console.error('[kalhub] could not start the hub.');
    process.exit(1);
  }
  // The token rides in the fragment, which never reaches a server or a log.
  const url = `${hubUrl('/login')}#${ensureToken()}`;
  out(`KalHub dashboard: ${url}`);
  if (!args.includes('--no-open')) openBrowser(url);
}

async function runStatus() {
  if (!(await hubUp())) {
    out(`KalHub hub is not running (${hubUrl()}). It starts with the first Claude session, or run: kalhub hub`);
    return;
  }
  const s = await api<Snapshot>('GET', '/api/state');
  const live = s.agents.filter((a: Agent) => a.status !== 'offline');
  out(`KalHub ${s.version} on ${hubUrl()} · up since ${s.startedAt}`);
  out(`${live.length} session${live.length === 1 ? '' : 's'} online, ${s.messages.length} messages stored`);
  for (const a of live) out(`  ${a.name.padEnd(24)} ${a.status.padEnd(7)} ${a.project} (${a.account})${a.mcp ? '' : ' [no MCP]'}`);
}

const HELP = `kalhub ${VERSION}: Claude Code sessions that talk to each other, with a live dashboard.

Usage: kalhub <command>

  init [--config-dir DIR]   Set up a Claude account (MCP server + hooks). Run once per account.
  dashboard [--no-open]     Open the live dashboard (starts the hub if needed).
  status                    Show the hub and online sessions.
  hub                       Run the hub in the foreground (it normally starts on its own).
  serve                     The MCP server Claude Code runs (stdio). Not for direct use.
  hook <Event>              The Claude Code hook. Not for direct use.
  token                     Print the hub token.

Hub: ${hubUrl()} (KALHUB_PORT changes the port). Data: ~/.kalhub (KALHUB_HOME).`;

const [cmd = '', ...rest] = process.argv.slice(2);
switch (cmd) {
  case 'serve': {
    const { runServe } = await import('./mcp');
    await runServe();
    break;
  }
  case 'hub':
    await runHub();
    break;
  case 'hook':
    await runHook(rest[0] ?? '');
    process.exit(0);
    break;
  case 'init':
    runInit(rest);
    break;
  case 'dashboard':
    await runDashboard(rest);
    break;
  case 'status':
    await runStatus();
    break;
  case 'token':
    out(ensureToken());
    break;
  case '--version':
  case '-v':
    out(VERSION);
    break;
  default:
    out(HELP);
    if (cmd && cmd !== 'help' && cmd !== '--help' && cmd !== '-h') process.exit(1);
}

