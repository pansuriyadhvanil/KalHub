import type { Agent, HubEvent, LiveUpdate, Message, Snapshot } from '@shared/protocol';

/** Everything the dashboard shows, kept current from the hub's live stream. */
export type HubState = {
  version: string;
  startedAt: string;
  capturePrompts: boolean;
  agents: Record<string, Agent>;
  messages: Record<string, Message>;
  /** Oldest first. */
  events: HubEvent[];
};

const MAX_EVENTS = 1500;

export function fromSnapshot(s: Snapshot): HubState {
  return {
    version: s.version,
    startedAt: s.startedAt,
    capturePrompts: s.capturePrompts,
    agents: Object.fromEntries(s.agents.map((a) => [a.id, a])),
    messages: Object.fromEntries(s.messages.map((m) => [m.id, m])),
    events: s.events,
  };
}

export function applyUpdate(state: HubState | null, u: LiveUpdate): HubState | null {
  if (u.kind === 'snapshot') return fromSnapshot(u.snapshot);
  if (!state) return state;
  switch (u.kind) {
    case 'agent':
      return { ...state, agents: { ...state.agents, [u.agent.id]: u.agent } };
    case 'message':
      return { ...state, messages: { ...state.messages, [u.message.id]: u.message } };
    case 'event': {
      const events = [...state.events, u.event];
      return { ...state, events: events.length > MAX_EVENTS ? events.slice(-MAX_EVENTS) : events };
    }
    case 'settings':
      return { ...state, capturePrompts: u.capturePrompts };
  }
}

export type Thread = { id: string; messages: Message[]; participants: string[]; last: Message };

/** Messages grouped by thread, most recently active first. */
export function threadsOf(messages: Record<string, Message>): Thread[] {
  const by = new Map<string, Message[]>();
  for (const m of Object.values(messages)) by.set(m.threadId, [...(by.get(m.threadId) ?? []), m]);
  return [...by.entries()]
    .map(([id, list]) => {
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      const participants = [...new Set(list.flatMap((m) => [m.fromName, m.toName]))];
      return { id, messages: list, participants, last: list[list.length - 1]! };
    })
    .sort((a, b) => b.last.createdAt.localeCompare(a.last.createdAt));
}

const ORDER = { busy: 0, online: 1, idle: 2, offline: 3 } as const;

/** Live sessions first (busy before idle), then most recently seen. */
export function sortAgents(agents: Agent[]): Agent[] {
  return [...agents].sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.lastSeenAt.localeCompare(a.lastSeenAt));
}
