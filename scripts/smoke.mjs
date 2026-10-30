/**
 * Loads the BUILT dashboard in a headless DOM with the hub mocked (fetch +
 * EventSource), once per scenario, and fails if it throws, logs a React error,
 * or doesn't show the text that scenario must show. Same pattern as KalNote.
 *
 *   npm run build && npm run smoke
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM } from 'jsdom';

const root = resolve(import.meta.dirname, '..');
const assets = join(root, 'dist', 'dashboard', 'assets');
const fx = JSON.parse(readFileSync(join(root, 'dev', 'fixtures.json'), 'utf8'));
const names = fx.agents.map((a) => a.name);

/** name → [hub behaviour, strings that must appear] */
const SCENARIOS = {
  live: [{ status: 200 }, ['KalHub', 'Live', ...names.slice(0, 2), 'finished its turn']],
  signed_out: [{ status: 401 }, ['Open the dashboard from your terminal', 'kalhub dashboard']],
  hub_down: [{ status: 0 }, ['Hub offline, retrying']],
  empty: [{ status: 200, snapshot: { ...fx, agents: [], messages: [], events: [] } }, ['Nothing yet']],
};

if (!process.env.SMOKE_SCENARIO) {
  const { spawnSync } = await import('node:child_process');
  let failures = 0;
  for (const name of Object.keys(SCENARIOS)) {
    const r = spawnSync(process.execPath, [import.meta.filename], { stdio: 'inherit', env: { ...process.env, SMOKE_SCENARIO: name } });
    if (r.status !== 0) failures++;
  }
  console.log(failures ? `\n${failures} smoke scenario(s) failed` : `\nall ${Object.keys(SCENARIOS).length} smoke scenarios passed`);
  process.exit(failures ? 1 : 0);
}

const name = process.env.SMOKE_SCENARIO;
const [hub, expected] = SCENARIOS[name];
const entry = readdirSync(assets).find((f) => f.startsWith('index-') && f.endsWith('.js'));
if (!entry) {
  console.error('No built dashboard: run `npm run build` first.');
  process.exit(1);
}

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://127.0.0.1:8800/',
  pretendToBeVisual: true,
});
const errors = [];
dom.window.addEventListener('error', (e) => errors.push(e.error ?? e.message));

const snapshot = hub.snapshot ?? fx;
globalThis.fetch = async (url) => {
  if (hub.status === 0) throw new TypeError('fetch failed');
  return new Response(JSON.stringify(hub.status === 200 ? snapshot : { error: 'unauthorized' }), { status: hub.status });
};
globalThis.EventSource = class {
  constructor() {
    setTimeout(() => this.onmessage?.({ data: JSON.stringify({ kind: 'snapshot', snapshot }) }), 20);
  }
  close() {}
};

dom.window.matchMedia = (q) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} });
for (const key of [
  'window', 'document', 'navigator', 'location', 'history', 'localStorage', 'HTMLElement', 'Element', 'Node', 'Event', 'CustomEvent',
  'MutationObserver', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'DOMParser', 'matchMedia',
]) {
  Object.defineProperty(globalThis, key, { value: dom.window[key], writable: true, configurable: true });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = false;

const originalError = console.error;
console.error = (...args) => {
  errors.push(args.map(String).join(' '));
  originalError(...args);
};

try {
  await import(pathToFileURL(join(assets, entry)).href);
} catch (err) {
  console.error = originalError;
  console.error(`FAIL  ${name}: bundle threw on load\n${err?.stack ?? err}`);
  process.exit(1);
}
await new Promise((r) => setTimeout(r, 600));
console.error = originalError;

const text = dom.window.document.body.textContent ?? '';
const missing = expected.filter((s) => !text.includes(s));
// The splash plays on every load, exactly as in KalNote.
if (!dom.window.document.querySelector('.splash .splash__logo')) missing.push('<.splash> markup');

if (errors.length || missing.length) {
  console.error(`FAIL  ${name}`);
  for (const e of errors) console.error(`  error: ${String(e?.stack ?? e).split('\n')[0]}`);
  for (const m of missing) console.error(`  missing: ${m}`);
  process.exit(1);
}
console.log(`ok    ${name}`);
process.exit(0);
