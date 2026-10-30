import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';

/** [parent pid, command name, full command line] of a process, or null. */
function info(pid: number): [number, string, string] | null {
  try {
    // Linux: /proc. The stat line's comm can hold spaces, so split after ")".
    const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
    const ppid = Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);
    const comm = readFileSync(`/proc/${pid}/comm`, 'utf8').trim();
    const cmd = readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' ');
    return [ppid, comm, cmd];
  } catch {
    /* not Linux, or the process is gone */
  }
  try {
    // macOS and other Unixes.
    const out = execFileSync('ps', ['-o', 'ppid=,comm=', '-p', String(pid)], { encoding: 'utf8', timeout: 1000 }).trim();
    const m = /^(\d+)\s+(.*)$/.exec(out);
    return m ? [Number(m[1]), basename(m[2]!), m[2]!] : null;
  } catch {
    return null;
  }
}

const isClaude = (comm: string, cmd: string) =>
  comm === 'claude' || /(^|\/)claude(\.exe)?(\s|$)/.test(cmd) || cmd.includes('@anthropic-ai/claude-code');

/**
 * The Claude Code process this one runs under. An MCP copy and the hooks of
 * the same session find the same pid, which is how the hub links them.
 * Falls back to `fallback` (the direct parent) when no ancestor looks like Claude.
 */
export function findClaudePid(start = process.ppid, fallback = process.ppid): number {
  // Tests (and odd setups) can pin it.
  const forced = Number(process.env.KALHUB_CLAUDE_PID);
  if (forced > 0) return forced;
  let pid = start;
  for (let i = 0; i < 12 && pid > 1; i++) {
    const p = info(pid);
    if (!p) break;
    if (isClaude(p[1], p[2])) return pid;
    pid = p[0];
  }
  return fallback;
}
