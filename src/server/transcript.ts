import { closeSync, openSync, readSync, statSync } from 'node:fs';
import type { Usage } from '@shared/protocol';

/** What a session's transcript tells us beyond the hooks. */
export type TranscriptFacts = {
  model?: string;
  title?: string;
  sessionName?: string;
  permissionMode?: string;
  usage: Usage;
  costUSD?: number;
  linesAdded?: number;
  linesRemoved?: number;
};

type Cursor = { offset: number; seen: Set<string>; facts: TranscriptFacts };

const MAX_CHUNK = 32 * 1024 * 1024;

/**
 * Tails Claude Code session transcripts (JSONL) incrementally: each call reads
 * only what was appended since the last one. Assistant messages repeat once
 * per content block with the same usage, so usage counts once per message id.
 */
export class Transcripts {
  private cursors = new Map<string, Cursor>();

  read(path: string): TranscriptFacts | null {
    let cur = this.cursors.get(path);
    if (!cur) {
      cur = { offset: 0, seen: new Set(), facts: { usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } } };
      this.cursors.set(path, cur);
    }
    let size: number;
    try {
      size = statSync(path).size;
    } catch {
      return null;
    }
    if (size < cur.offset) {
      // Rewritten (e.g. compacted): start over.
      this.cursors.delete(path);
      return this.read(path);
    }
    if (size === cur.offset) return cur.facts;

    const len = Math.min(size - cur.offset, MAX_CHUNK);
    const buf = Buffer.alloc(len);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, buf, 0, len, cur.offset);
    } finally {
      closeSync(fd);
    }
    // Only whole lines: a line still being written is read next time.
    const end = buf.lastIndexOf(0x0a);
    if (end < 0) return cur.facts;
    cur.offset += end + 1;
    for (const line of buf.subarray(0, end).toString('utf8').split('\n')) {
      if (line) this.apply(cur, line);
    }
    return cur.facts;
  }

  private apply(cur: Cursor, line: string) {
    let o: Record<string, any>;
    try {
      o = JSON.parse(line);
    } catch {
      return;
    }
    const f = cur.facts;
    switch (o.type) {
      case 'assistant': {
        const m = o.message ?? {};
        if (typeof m.model === 'string' && !m.model.startsWith('<')) f.model = m.model;
        const id = typeof m.id === 'string' ? m.id : null;
        if (!id || cur.seen.has(id) || !m.usage) return;
        cur.seen.add(id);
        f.usage.input += m.usage.input_tokens ?? 0;
        f.usage.output += m.usage.output_tokens ?? 0;
        f.usage.cacheRead += m.usage.cache_read_input_tokens ?? 0;
        f.usage.cacheWrite += m.usage.cache_creation_input_tokens ?? 0;
        return;
      }
      case 'ai-title':
        if (typeof o.aiTitle === 'string') f.title = o.aiTitle.slice(0, 200);
        return;
      case 'agent-name':
        if (typeof o.agentName === 'string') f.sessionName = o.agentName.slice(0, 100);
        return;
      case 'permission-mode':
        if (typeof o.permissionMode === 'string') f.permissionMode = o.permissionMode;
        return;
      case 'cost-state':
        if (typeof o.totalCostUSD === 'number') f.costUSD = o.totalCostUSD;
        if (typeof o.totalLinesAdded === 'number') f.linesAdded = o.totalLinesAdded;
        if (typeof o.totalLinesRemoved === 'number') f.linesRemoved = o.totalLinesRemoved;
        return;
    }
  }
}
