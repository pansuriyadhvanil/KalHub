import { spawn } from 'node:child_process';
import { basename } from 'node:path';
import { DEFAULT_HUB_PORT, HUB_HOST } from '@shared/constants';
import { ensureToken } from './store';

export const hubPort = () => Number(process.env.KALHUB_PORT) || DEFAULT_HUB_PORT;
export const hubUrl = (path = '') => `http://${HUB_HOST}:${hubPort()}${path}`;

/** Claude account of this process: CLAUDE_CONFIG_DIR ".claude-work" → "work". */
export function accountName(): string {
  const dir = process.env.CLAUDE_CONFIG_DIR;
  if (!dir) return 'default';
  return basename(dir.replace(/[\\/]+$/, '')).replace(/^\.?claude-?/, '') || 'default';
}

export class HubError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Authenticated JSON call to the hub. */
export async function api<T>(method: string, path: string, body?: unknown, timeoutMs = 5000): Promise<T> {
  const res = await fetch(hubUrl(path), {
    method,
    headers: { Authorization: `Bearer ${ensureToken()}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new HubError(res.status, data.error ?? `hub answered ${res.status}`);
  return data as T;
}

export async function hubUp(timeoutMs = 800): Promise<boolean> {
  try {
    const res = await fetch(hubUrl('/api/health'), { signal: AbortSignal.timeout(timeoutMs) });
    return res.ok && ((await res.json()) as { name?: string }).name === 'kalhub';
  } catch {
    return false;
  }
}

/**
 * Makes sure a hub is listening, starting one detached if not. It outlives
 * the session that started it. If several start at once, the port decides:
 * the losers exit and everyone uses the winner.
 */
export async function ensureHub(): Promise<boolean> {
  if (await hubUp()) return true;
  // Every kalhub process runs dist/cli.js (code is split into chunks, so not import.meta.url).
  const cli = process.argv[1]!;
  const child = spawn(process.execPath, [cli, 'hub'], { detached: true, stdio: 'ignore', env: process.env });
  child.unref();
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 150));
    if (await hubUp(300)) return true;
  }
  return false;
}
