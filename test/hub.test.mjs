import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { request } from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const port = 18800 + Math.floor(Math.random() * 900);
const home = mkdtempSync(join(tmpdir(), 'kalhub-test-'));
const project = mkdtempSync(join(tmpdir(), 'kalhub-proj-'));
const env = { ...process.env, KALHUB_HOME: home, KALHUB_PORT: String(port) };
const base = `http://127.0.0.1:${port}`;

let hub;
let token;
const clients = [];
/** name → channel notifications received */
const inbox = new Map();

const api = async (method, path, body, auth = true) => {
  const res = await fetch(base + path, {
    method,
    headers: { ...(auth ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
};

const wait = async (fn, ms = 4000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('timed out');
};

/** An MCP client playing one Claude Code session. */
async function session(label, extraEnv = {}) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [cli, 'serve'],
    env: { ...env, CLAUDE_PROJECT_DIR: project, ...extraEnv },
    stderr: 'pipe',
  });
  const client = new Client({ name: 'test-claude', version: '1.0.0' });
  const got = [];
  inbox.set(label, got);
  client.fallbackNotificationHandler = async (n) => {
    if (n.method === 'notifications/claude/channel') got.push(n.params);
  };
  await client.connect(transport);
  clients.push(client);
  const call = async (name, args = {}) => {
    const r = await client.callTool({ name, arguments: args });
    return { text: r.content[0].text, isError: !!r.isError };
  };
  return { client, call, got };
}

before(async () => {
  hub = spawn(process.execPath, [cli, 'hub'], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  await wait(async () => (await fetch(`${base}/api/health`).catch(() => null))?.ok);
  token = readFileSync(join(home, 'token'), 'utf8').trim();
});

after(async () => {
  for (const c of clients) await c.close().catch(() => {});
  hub.kill();
});

test('health is open, everything else needs the token and a loopback host', async () => {
  assert.equal((await api('GET', '/api/health', null, false)).json.name, 'kalhub');
  assert.equal((await api('GET', '/api/state', null, false)).status, 401);
  // fetch can't forge Host (DNS rebinding), so use node:http.
  const evil = await new Promise((resolve, reject) =>
    request({ host: '127.0.0.1', port, path: '/api/health', headers: { Host: 'evil.example' } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    })
      .on('error', reject)
      .end(),
  );
  assert.equal(evil, 403);
  const cross = await fetch(`${base}/api/state`, { headers: { Authorization: `Bearer ${token}`, Origin: 'https://evil.example' } });
  assert.equal(cross.status, 403);
});

let alpha, beta;

test('sessions register by name, or get a tech-creature name', async () => {
  alpha = await session('alpha', { KALHUB_NAME: 'Alpha Backend', KALHUB_CLAUDE_PID: '1001' });
  beta = await session('beta', { KALHUB_NAME: 'beta', KALHUB_CLAUDE_PID: '1002' });
  const anon = await session('anon', { KALHUB_CLAUDE_PID: '1003' });
  assert.match((await alpha.call('whoami')).text, /You are "alpha-backend"/);
  const who = (await anon.call('whoami')).text;
  assert.match(who, /You are "[a-z]+-[a-z]+(-\d+)?"/);
  const list = (await alpha.call('list_agents')).text;
  assert.match(list, /- beta \(/);
  assert.doesNotMatch(list, /alpha-backend/, 'list_agents leaves yourself out');
});

test('a message reaches the other session as a channel event and can be acked', async () => {
  await wait(async () => (await api('GET', '/api/agents')).json.filter((a) => a.status !== 'offline').length >= 3);
  const sent = await alpha.call('send_message', { to: 'beta', text: 'Can you expose /api/users?' });
  assert.match(sent.text, /Sent to beta \(message_id (msg_\w+), delivered/);
  const id = /message_id (msg_\w+)/.exec(sent.text)[1];

  const n = await wait(() => beta.got.find((p) => p.meta.message_id === id));
  assert.equal(n.meta.from, 'alpha-backend');
  assert.match(n.content, /Can you expose \/api\/users\?/);
  for (const k of Object.keys(n.meta)) assert.match(k, /^[A-Za-z0-9_]+$/, 'channel meta keys must be identifiers');

  assert.match((await beta.call('acknowledge_message', { message_id: id, status: 'received' })).text, /received/);
  const reply = await beta.call('send_message', { to: 'alpha-backend', text: 'Done, it is live.', reply_to: id });
  assert.match(reply.text, /Sent to alpha-backend/);
  await beta.call('acknowledge_message', { message_id: id, status: 'done', summary: 'Added the endpoint' });

  const state = (await api('GET', '/api/state')).json;
  const m = state.messages.find((x) => x.id === id);
  assert.equal(m.status, 'done');
  assert.equal(m.summary, 'Added the endpoint');
  const r = state.messages.find((x) => x.replyTo === id);
  assert.equal(r.threadId, m.threadId);
  assert.equal(r.hop, 1);
  assert.equal(state.agents.find((a) => a.name === 'beta').channel, true, 'an ack of a channel-only message confirms the channel');
  assert.match((await alpha.call('read_messages', { with: 'beta' })).text, /Done, it is live\./);
});

test('unknown names, duplicates and floods are refused', async () => {
  const unknown = await alpha.call('send_message', { to: 'nobody', text: 'hi' });
  assert.ok(unknown.isError);
  assert.match(unknown.text, /No agent named "nobody". Online: /);

  await alpha.call('send_message', { to: 'beta', text: 'same text' });
  const dup = await alpha.call('send_message', { to: 'beta', text: 'same text' });
  assert.ok(dup.isError);
  assert.match(dup.text, /duplicate/);

  let limited = null;
  for (let i = 0; i < 25 && !limited; i++) {
    const r = await alpha.call('send_message', { to: 'beta', text: `flood ${i}` });
    if (r.isError) limited = r.text;
  }
  assert.match(limited, /rate limit/);
});

test('hooks report activity, and the prompt hook delivers what the channel did not', async () => {
  const gamma = await session('gamma', { KALHUB_NAME: 'gamma', KALHUB_CLAUDE_PID: '1004' });
  await gamma.call('whoami');
  const sent = await beta.call('send_message', { to: 'gamma', text: 'Fallback please' });
  const id = /message_id (msg_\w+)/.exec(sent.text)[1];

  const hook = (event, input) =>
    spawnSync(process.execPath, [cli, 'hook', event], {
      env: { ...env, KALHUB_CLAUDE_PID: '1004' },
      input: JSON.stringify({ session_id: 'sess-gamma', cwd: project, ...input }),
      encoding: 'utf8',
    });

  const r = hook('UserPromptSubmit', { prompt: 'what is new?' });
  assert.equal(r.status, 0);
  const ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  assert.match(ctx, new RegExp(id));
  assert.match(ctx, /Fallback please/);
  assert.equal(hook('UserPromptSubmit', { prompt: 'again' }).stdout, '', 'injected once');

  assert.equal(hook('PreToolUse', { tool_name: 'Bash', tool_input: { command: 'npm test' } }).status, 0);
  let g = (await api('GET', '/api/agents')).json.find((a) => a.name === 'gamma');
  assert.equal(g.status, 'busy');
  assert.equal(g.currentTool, 'Bash');
  assert.equal(g.sessionId, 'sess-gamma');
  assert.equal(g.lastPrompt, 'again');

  hook('Stop', {});
  g = (await api('GET', '/api/agents')).json.find((a) => a.name === 'gamma');
  assert.equal(g.status, 'idle');
  const feed = (await api('GET', '/api/state')).json.events.map((e) => e.text).join('\n');
  assert.match(feed, /gamma · Bash: npm test/);

  // A hook with the hub down must still exit 0 and print nothing.
  const down = spawnSync(process.execPath, [cli, 'hook', 'PreToolUse'], {
    env: { ...env, KALHUB_PORT: '1' },
    input: '{}',
    encoding: 'utf8',
  });
  assert.equal(down.status, 0);
  assert.equal(down.stdout, '');
});

test('the dashboard logs in with the token and gets a live snapshot', async () => {
  const bad = await api('POST', '/api/login', { token: 'nope' }, false);
  assert.equal(bad.status, 401);
  const res = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
  const cookie = res.headers.get('set-cookie');
  assert.match(cookie, /kalhub_session=[\w-]+; HttpOnly; SameSite=Strict/);
  const stream = await fetch(`${base}/api/events`, { headers: { Cookie: cookie.split(';')[0] } });
  const reader = stream.body.getReader();
  let buf = '';
  while (!buf.includes('"kind":"snapshot"')) buf += new TextDecoder().decode((await reader.read()).value);
  assert.match(buf, /alpha-backend/);
  await reader.cancel();
});
