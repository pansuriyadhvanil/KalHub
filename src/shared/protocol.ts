import { z } from 'zod';

/** Contracts between the per-session MCP copies, hooks, the hub and the
 *  dashboard. Every string crossing into the hub is length-capped. */

export type AgentStatus = 'online' | 'busy' | 'idle' | 'offline';

export type Usage = { input: number; output: number; cacheRead: number; cacheWrite: number };

/** One Claude Code session, as the hub knows it. */
export type Agent = {
  id: string;
  name: string;
  /** What the session says it's working on (set_identity). */
  about?: string;
  cwd: string;
  /** Folder name of `cwd`. */
  project: string;
  /** Claude account, from CLAUDE_CONFIG_DIR (".claude-work" → "work"). */
  account: string;
  /** The `claude` process this session runs in: links the MCP copy and hooks. */
  claudePid: number;
  status: AgentStatus;
  /** Has a KalHub MCP copy connected (can send and receive messages). */
  mcp: boolean;
  /** Claude acked a message only the channel delivered: channel events reach it. */
  channel: boolean;
  client?: { name: string; version: string };
  connectedAt: string;
  lastSeenAt: string;
  // From hooks and the session transcript:
  sessionId?: string;
  transcriptPath?: string;
  title?: string;
  sessionName?: string;
  model?: string;
  permissionMode?: string;
  usage?: Usage;
  costUSD?: number;
  linesAdded?: number;
  linesRemoved?: number;
  currentTool?: string;
  lastPrompt?: string;
  lastActivityAt?: string;
};

export type MessageStatus = 'sent' | 'delivered' | 'received' | 'done' | 'blocked';

export type Message = {
  id: string;
  threadId: string;
  from: string;
  fromName: string;
  to: string;
  toName: string;
  text: string;
  replyTo?: string;
  /** Replies since the thread started (loop guard). */
  hop: number;
  status: MessageStatus;
  /** How it reached the receiving Claude. */
  via?: 'channel' | 'hook' | 'tool';
  summary?: string;
  blockedReason?: string;
  createdAt: string;
  updatedAt: string;
};

export type HubEventType =
  | 'agent.online'
  | 'agent.offline'
  | 'agent.updated'
  | 'message'
  | 'message.status'
  | 'session.start'
  | 'session.stop'
  | 'prompt'
  | 'tool.start'
  | 'tool.end'
  | 'notification';

/** One line of the activity feed. */
export type HubEvent = {
  id: string;
  at: string;
  type: HubEventType;
  agentId?: string;
  agentName?: string;
  /** Short human text for the feed. */
  text: string;
  messageId?: string;
  tool?: string;
};

/** Everything the dashboard needs on load; live updates follow on /api/events. */
export type Snapshot = {
  version: string;
  startedAt: string;
  capturePrompts: boolean;
  agents: Agent[];
  messages: Message[];
  events: HubEvent[];
};

/** Dashboard live stream payloads. */
export type LiveUpdate =
  | { kind: 'snapshot'; snapshot: Snapshot }
  | { kind: 'agent'; agent: Agent }
  | { kind: 'message'; message: Message }
  | { kind: 'event'; event: HubEvent }
  | { kind: 'settings'; capturePrompts: boolean };

// ---- request bodies (validated by the hub) ----

export const RegisterBody = z.object({
  name: z.string().max(60).optional(),
  cwd: z.string().max(1000),
  account: z.string().max(60),
  claudePid: z.number().int().nonnegative(),
  client: z.object({ name: z.string().max(80), version: z.string().max(40) }).optional(),
});

export const IdentityBody = z.object({
  name: z.string().max(60).optional(),
  about: z.string().max(300).optional(),
});

export const SendBody = z.object({
  from: z.string().max(40),
  to: z.string().min(1).max(60),
  text: z.string().trim().min(1).max(16_000),
  replyTo: z.string().max(40).optional(),
});

export const AckBody = z.object({
  agentId: z.string().max(40),
  status: z.enum(['received', 'done']),
  summary: z.string().max(2000).optional(),
});

/** Claude Code hook input, the parts we use; plus where the hook ran. */
export const HookBody = z.object({
  event: z.string().max(40),
  claudePid: z.number().int().nonnegative(),
  account: z.string().max(60),
  input: z
    .object({
      session_id: z.string().max(100).optional(),
      transcript_path: z.string().max(2000).optional(),
      cwd: z.string().max(1000).optional(),
      permission_mode: z.string().max(40).optional(),
      prompt: z.string().optional(),
      tool_name: z.string().max(200).optional(),
      tool_input: z.unknown().optional(),
      message: z.string().max(2000).optional(),
      source: z.string().max(40).optional(),
      model: z.unknown().optional(),
    })
    .passthrough(),
});

export type RegisterBody = z.infer<typeof RegisterBody>;
export type SendBody = z.infer<typeof SendBody>;
export type HookBody = z.infer<typeof HookBody>;

/** What a hook gets back: text for UserPromptSubmit's additionalContext. */
export type HookReply = { context?: string };

/** What an MCP copy gets on its stream. */
export type AgentPush = { kind: 'message'; message: Message } | { kind: 'renamed'; name: string };
