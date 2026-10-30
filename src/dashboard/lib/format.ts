import type { Agent, Usage } from '@shared/protocol';

export function relativeTime(iso: string | undefined, now = Date.now()): string {
  if (!iso) return '—';
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function compact(n: number | undefined): string {
  if (!n) return '0';
  if (n < 1000) return String(n);
  if (n < 1_000_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}k`;
  return `${(n / 1_000_000).toFixed(1)}M`;
}

export const totalTokens = (u?: Usage) => (u ? u.input + u.output + u.cacheRead + u.cacheWrite : 0);

export const usd = (n: number | undefined) => (n === undefined ? '—' : `$${n < 10 ? n.toFixed(2) : n.toFixed(0)}`);

/** "claude-opus-5-5" → "Opus 5.5" */
export function modelLabel(model?: string): string {
  if (!model) return '—';
  const m = /claude-([a-z]+)-(\d+)-(\d+)/.exec(model);
  return m ? `${m[1]![0]!.toUpperCase()}${m[1]!.slice(1)} ${m[2]}.${m[3]}` : model;
}

export function uptime(agent: Agent, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(agent.connectedAt)) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

/** Brand-palette colour for a name (same name, same colour). */
const AVATAR = ['bg-coral text-on-brand', 'bg-mint text-on-brand', 'bg-gold text-on-brand', 'bg-foreground text-background', 'bg-coral-soft', 'bg-mint-soft', 'bg-gold-soft'];
export function avatarClass(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR[h % AVATAR.length]!;
}

export const initials = (name: string) =>
  name
    .split('-')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
