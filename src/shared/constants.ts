export const HUB_HOST = '127.0.0.1';
/** The dashboard and hub live here (KalNote's bridges use 8790–8799); KALHUB_PORT overrides. */
export const DEFAULT_HUB_PORT = 8800;
export const VERSION = '0.1.0';
/** Cookie the dashboard holds after /login. */
export const SESSION_COOKIE = 'kalhub_session';

/** Loop guards, enforced by the hub. */
export const LIMITS = {
  /** Messages one agent may send per minute. */
  perMinute: 20,
  /** Replies in one thread before the hub stops it. */
  maxHops: 30,
  /** The same text to the same agent within this window is a duplicate. */
  dedupeMs: 60_000,
  maxText: 16_000,
  /** An agent whose MCP stream dropped stays "online" this long (reconnects). */
  offlineGraceMs: 4_000,
} as const;
