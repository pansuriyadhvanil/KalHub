import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Agent, HubEvent, Message } from '@shared/protocol';

/** Everything KalHub keeps lives here (KALHUB_HOME overrides, e.g. in tests). */
export const home = () => process.env.KALHUB_HOME || join(homedir(), '.kalhub');

/** Shared secret for the hub API: MCP copies, hooks and the dashboard login use it. */
export function ensureToken(): string {
  const dir = home();
  const file = join(dir, 'token');
  try {
    const t = readFileSync(file, 'utf8').trim();
    if (t) return t;
  } catch {
    /* first run */
  }
  mkdirSync(dir, { recursive: true });
  const token = randomBytes(32).toString('base64url');
  try {
    writeFileSync(file, token + '\n', { flag: 'wx', mode: 0o600 });
    return token;
  } catch {
    return readFileSync(file, 'utf8').trim(); // another process won the race
  }
}

const MAX_EVENTS = 2000;
const MAX_MESSAGES = 5000;
/** Logs past this size are trimmed to their newest lines when the hub starts. */
const COMPACT_BYTES = 20 * 1024 * 1024;

type Settings = { capturePrompts: boolean };

function readLines<T>(file: string, keep: number): T[] {
  if (!existsSync(file)) return [];
  const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const out: T[] = [];
  for (const line of lines.slice(-keep * 4)) {
    try {
      out.push(JSON.parse(line) as T);
    } catch {
      /* torn last line after a crash */
    }
  }
  return out;
}

/**
 * Append-only JSONL history plus a JSON snapshot of agents. No native
 * dependencies, so `npm i -g kalhub` works anywhere. Only the hub writes.
 */
export class Store {
  readonly dir = home();
  agents = new Map<string, Agent>();
  messages = new Map<string, Message>();
  events: HubEvent[] = [];
  settings: Settings = { capturePrompts: true };
  private agentsTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    mkdirSync(this.dir, { recursive: true });
    this.compact('messages.jsonl');
    this.compact('events.jsonl');
    try {
      for (const a of JSON.parse(readFileSync(join(this.dir, 'agents.json'), 'utf8')) as Agent[]) {
        // Nobody is connected to a hub that just started.
        this.agents.set(a.id, { ...a, status: 'offline', currentTool: undefined });
      }
    } catch {
      /* none yet */
    }
    // Later lines are newer states of the same message.
    for (const m of readLines<Message>(join(this.dir, 'messages.jsonl'), MAX_MESSAGES)) this.messages.set(m.id, m);
    this.events = readLines<HubEvent>(join(this.dir, 'events.jsonl'), MAX_EVENTS).slice(-MAX_EVENTS);
    try {
      this.settings = { ...this.settings, ...JSON.parse(readFileSync(join(this.dir, 'settings.json'), 'utf8')) };
    } catch {
      /* defaults */
    }
  }

  private compact(name: string) {
    const file = join(this.dir, name);
    try {
      if (statSync(file).size < COMPACT_BYTES) return;
      const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean).slice(-MAX_EVENTS * 2);
      writeFileSync(`${file}.tmp`, lines.join('\n') + '\n');
      renameSync(`${file}.tmp`, file);
    } catch {
      /* missing or unreadable: start fresh */
    }
  }

  saveAgent(a: Agent) {
    this.agents.set(a.id, a);
    // Agents change on every hook; write the snapshot at most every 2 s.
    this.agentsTimer ??= setTimeout(() => {
      this.agentsTimer = undefined;
      this.flushAgents();
    }, 2000);
  }

  flushAgents() {
    const file = join(this.dir, 'agents.json');
    writeFileSync(`${file}.tmp`, JSON.stringify([...this.agents.values()], null, 1));
    renameSync(`${file}.tmp`, file);
  }

  saveMessage(m: Message) {
    this.messages.set(m.id, m);
    if (this.messages.size > MAX_MESSAGES) this.messages.delete(this.messages.keys().next().value!);
    appendFileSync(join(this.dir, 'messages.jsonl'), JSON.stringify(m) + '\n');
  }

  addEvent(e: HubEvent) {
    this.events.push(e);
    if (this.events.length > MAX_EVENTS) this.events.splice(0, this.events.length - MAX_EVENTS);
    appendFileSync(join(this.dir, 'events.jsonl'), JSON.stringify(e) + '\n');
  }

  saveSettings(s: Partial<Settings>) {
    this.settings = { ...this.settings, ...s };
    writeFileSync(join(this.dir, 'settings.json'), JSON.stringify(this.settings, null, 2));
  }
}
