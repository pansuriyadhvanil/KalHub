#!/usr/bin/env node
/**
 * Demo: starts a throwaway hub (own port + data dir) with a few fake Claude
 * sessions that chat, report tool use and finish turns, so the dashboard has
 * something to show. `node scripts/demo.mjs [port]`, then open the printed URL.
 * Ctrl+C stops everything; your real ~/.kalhub is never touched.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const port = Number(process.argv[2]) || 8899;
const home = mkdtempSync(join(tmpdir(), 'kalhub-demo-'));
const env = { ...process.env, KALHUB_HOME: home, KALHUB_PORT: String(port) };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const hub = spawn(process.execPath, [cli, 'hub'], { env, stdio: 'inherit' });
for (let i = 0; i < 50; i++) {
  if ((await fetch(`http://127.0.0.1:${port}/api/health`).catch(() => null))?.ok) break;
  await sleep(100);
}
const token = readFileSync(join(home, 'token'), 'utf8').trim();

const SESSIONS = [
  { name: 'hrms-backend', pid: 51001, cwd: '/home/dev/clients/Nivrity/hrms', account: 'work', about: 'Building the leave-approval API' },
  { name: '', pid: 51002, cwd: '/home/dev/clients/Nivrity/hrms-web', account: 'work', about: 'Leave screens in the web app' },
  { name: 'kalnote', pid: 51003, cwd: '/home/dev/kalki/helper/kalnote', account: 'personal', about: '' },
];

const s = [];
for (const d of SESSIONS) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [cli, 'serve'],
    env: { ...env, KALHUB_CLAUDE_PID: String(d.pid), CLAUDE_PROJECT_DIR: d.cwd, CLAUDE_CONFIG_DIR: `/home/dev/.claude-${d.account}`, ...(d.name ? { KALHUB_NAME: d.name } : {}) },
    stderr: 'ignore',
  });
  const client = new Client({ name: 'claude-code', version: '2.1.311' });
  client.fallbackNotificationHandler = async () => {};
  await client.connect(transport);
  const call = async (name, args = {}) => (await client.callTool({ name, arguments: args })).content[0].text;
  const me = /You are "([^"]+)"/.exec(await call('whoami'))[1];
  if (d.about) await call('set_identity', { about: d.about });
  s.push({ ...d, client, call, me });
}

// A small fake transcript per session, so the dashboard has model, tokens, cost and a title.
const TRANSCRIPT = {
  51001: { model: 'claude-opus-5-5', title: 'Leave approval API', turns: 14, cost: 2.84, added: 212, removed: 37 },
  51002: { model: 'claude-sonnet-5-5', title: 'Approve button in leaves UI', turns: 9, cost: 0.61, added: 88, removed: 12 },
  51003: { model: 'claude-opus-5-5', title: 'Kalnote SSH setup', turns: 21, cost: 1.42, added: 91, removed: 21 },
};
for (const d of s) {
  const t = TRANSCRIPT[d.pid];
  const lines = [
    { type: 'ai-title', aiTitle: t.title },
    { type: 'permission-mode', permissionMode: 'auto' },
    ...Array.from({ length: t.turns }, (_, i) => ({
      type: 'assistant',
      message: {
        id: `msg_demo_${d.pid}_${i}`,
        model: t.model,
        usage: { input_tokens: 40 + i, output_tokens: 600 + i * 37, cache_read_input_tokens: 21000 + i * 900, cache_creation_input_tokens: 1800 },
      },
    })),
    { type: 'cost-state', totalCostUSD: t.cost, totalLinesAdded: t.added, totalLinesRemoved: t.removed },
  ];
  d.transcript = join(home, `transcript-${d.pid}.jsonl`);
  writeFileSync(d.transcript, lines.map((l) => JSON.stringify(l)).join('\n') + '\n');
}

const hook = (who, event, input = {}) =>
  spawnSync(process.execPath, [cli, 'hook', event], {
    env: { ...env, KALHUB_CLAUDE_PID: String(who.pid), CLAUDE_CONFIG_DIR: `/home/dev/.claude-${who.account}` },
    input: JSON.stringify({ session_id: `sess-${who.pid}`, transcript_path: who.transcript, cwd: who.cwd, permission_mode: 'auto', ...input }),
  });

const [api, web, note] = s;
hook(api, 'SessionStart', { source: 'startup' });
hook(web, 'SessionStart', { source: 'startup' });
hook(note, 'SessionStart', { source: 'resume' });
hook(api, 'UserPromptSubmit', { prompt: 'Add POST /leaves/:id/approve with manager checks, then tell the web session.' });
hook(api, 'PreToolUse', { tool_name: 'Read', tool_input: { file_path: '/home/dev/clients/Nivrity/hrms/src/leaves/routes.ts' } });
hook(api, 'PostToolUse', { tool_name: 'Read' });
hook(api, 'PreToolUse', { tool_name: 'Edit', tool_input: { file_path: '/home/dev/clients/Nivrity/hrms/src/leaves/approve.ts' } });
hook(api, 'PostToolUse', { tool_name: 'Edit' });
hook(api, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test -- leaves' } });
await sleep(400);

const id = (t) => /message_id (msg_\w+)/.exec(t)[1];
const m1 = id(await api.call('send_message', { to: web.me, text: 'POST /leaves/:id/approve is live on dev. Body: { comment?: string }. Returns the updated leave. 403 if the caller is not the manager.' }));
await sleep(300);
hook(api, 'PostToolUse', { tool_name: 'Bash' });
hook(api, 'Stop');
await web.call('acknowledge_message', { message_id: m1, status: 'received' });
hook(web, 'UserPromptSubmit', { prompt: 'Wire the Approve button to the new endpoint.' });
hook(web, 'PreToolUse', { tool_name: 'Edit', tool_input: { file_path: '/home/dev/clients/Nivrity/hrms-web/src/leaves/ApproveButton.tsx' } });
await sleep(300);
const m2 = id(await web.call('send_message', { to: api.me, text: 'Thanks! Does it also return the approver name? The UI shows "Approved by …".', reply_to: m1 }));
await api.call('acknowledge_message', { message_id: m2, status: 'received' });
await sleep(300);
const m3 = id(await api.call('send_message', { to: web.me, text: 'Yes: approvedBy { id, name } is in the response now.', reply_to: m2 }));
await api.call('acknowledge_message', { message_id: m2, status: 'done', summary: 'Added approvedBy to the approve response' });
await web.call('acknowledge_message', { message_id: m3, status: 'done', summary: 'Approve button wired, shows approver name' });
await web.call('acknowledge_message', { message_id: m1, status: 'done', summary: 'Approve flow done in the web app' });
hook(web, 'PostToolUse', { tool_name: 'Edit' });
hook(web, 'Stop');
await note.call('send_message', { to: '*', text: 'Heads up: I am restarting the shared dev database in 5 minutes.' });
hook(note, 'Notification', { message: 'Claude needs your permission to use Bash' });
hook(note, 'PreToolUse', { tool_name: 'Bash', tool_input: { command: 'docker compose restart db' } });

const url = `http://127.0.0.1:${port}/login#${token}`;
console.log(`\nKalHub demo running. Open:\n  ${url}\n(Ctrl+C to stop; data in ${home})`);
process.on('SIGINT', async () => {
  for (const x of s) await x.client.close().catch(() => {});
  hub.kill();
  process.exit(0);
});
