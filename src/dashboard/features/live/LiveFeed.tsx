import { useMemo, useState } from 'react';
import {
  ActivityIcon,
  BellIcon,
  CircleCheckIcon,
  LogInIcon,
  LogOutIcon,
  MessageSquareIcon,
  PauseIcon,
  PlayIcon,
  SquareTerminalIcon,
  UserPenIcon,
  WrenchIcon,
} from 'lucide-react';
import type { HubEvent, HubEventType } from '@shared/protocol';
import { Button } from '@/components/ui/button';
import { EmptyState, FilterChip } from '@/components/common/primitives';
import { clock } from '@/lib/format';
import type { HubState } from '@/lib/live';
import { cn } from '@/lib/utils';

type Filter = 'all' | 'messages' | 'tools' | 'prompts' | 'sessions';

const FILTERS: { key: Filter; label: string; types: HubEventType[] }[] = [
  { key: 'all', label: 'All', types: [] },
  { key: 'messages', label: 'Messages', types: ['message', 'message.status'] },
  { key: 'tools', label: 'Tools', types: ['tool.start', 'tool.end'] },
  { key: 'prompts', label: 'Prompts', types: ['prompt', 'session.stop', 'notification'] },
  { key: 'sessions', label: 'Sessions', types: ['agent.online', 'agent.offline', 'agent.updated', 'session.start'] },
];

const ICON: Record<HubEventType, typeof ActivityIcon> = {
  'agent.online': LogInIcon,
  'agent.offline': LogOutIcon,
  'agent.updated': UserPenIcon,
  message: MessageSquareIcon,
  'message.status': CircleCheckIcon,
  'session.start': PlayIcon,
  'session.stop': SquareTerminalIcon,
  prompt: SquareTerminalIcon,
  'tool.start': WrenchIcon,
  'tool.end': WrenchIcon,
  notification: BellIcon,
};

const TONE: Partial<Record<HubEventType, string>> = {
  message: 'bg-coral-soft text-foreground',
  'message.status': 'bg-mint-soft text-foreground',
  prompt: 'bg-gold-soft text-foreground',
  notification: 'bg-gold-soft text-foreground',
};

/** Every session's activity as it happens, newest on top. */
export function LiveFeed({
  state,
  onOpenAgent,
  initialPaused = false,
}: {
  state: HubState;
  onOpenAgent: (id: string) => void;
  initialPaused?: boolean;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [agent, setAgent] = useState<string>('');
  // Pausing freezes the list where it is; new events still arrive underneath.
  const [pausedAt, setPausedAt] = useState<number | null>(initialPaused ? state.events.length : null);

  const events = useMemo(() => {
    const types = FILTERS.find((f) => f.key === filter)!.types;
    const upto = pausedAt ?? state.events.length;
    return state.events
      .slice(0, upto)
      .filter((e) => (!types.length || types.includes(e.type)) && (!agent || e.agentId === agent))
      .reverse()
      .slice(0, 400);
  }, [state.events, filter, agent, pausedAt]);

  const agents = Object.values(state.agents).sort((a, b) => a.name.localeCompare(b.name));
  const waiting = pausedAt === null ? 0 : state.events.length - pausedAt;

  return (
    <div className='flex h-full flex-col gap-3'>
      <div className='flex flex-wrap items-center gap-2'>
        <div className='flex gap-1 overflow-x-auto'>
          {FILTERS.map((f) => (
            <FilterChip key={f.key} active={filter === f.key} onClick={() => setFilter(f.key)}>
              {f.label}
            </FilterChip>
          ))}
        </div>
        <select
          className='bg-background h-7 rounded-md border px-2 text-xs'
          value={agent}
          onChange={(e) => setAgent(e.target.value)}
          aria-label='Filter by session'
        >
          <option value=''>All sessions</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <Button
          size='sm'
          variant={pausedAt === null ? 'outline' : 'default'}
          className='ml-auto'
          onClick={() => setPausedAt(pausedAt === null ? state.events.length : null)}
        >
          {pausedAt === null ? <PauseIcon /> : <PlayIcon />}
          {pausedAt === null ? 'Pause' : waiting ? `Resume · ${waiting} new` : 'Resume'}
        </Button>
      </div>

      <div className='bg-card min-h-0 flex-1 overflow-y-auto rounded-xl border'>
        {events.length === 0 ? (
          <EmptyState
            className='py-16'
            icon={<ActivityIcon />}
            title='Nothing yet'
            body='Activity from every Claude Code session with KalHub shows up here as it happens.'
          />
        ) : (
          <ol>
            {events.map((e) => (
              <FeedRow key={e.id} event={e} onOpenAgent={onOpenAgent} />
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

function FeedRow({ event: e, onOpenAgent }: { event: HubEvent; onOpenAgent: (id: string) => void }) {
  const Icon = ICON[e.type];
  return (
    <li className='hover:bg-muted/40 flex items-start gap-3 border-b px-3 py-2 last:border-0'>
      <span className={cn('mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md', TONE[e.type] ?? 'bg-muted text-muted-foreground')}>
        <Icon className='size-3.5' />
      </span>
      <p className='min-w-0 flex-1 text-sm leading-snug break-words'>
        {e.agentId && e.agentName && e.text.startsWith(e.agentName) ? (
          <>
            <button type='button' className='font-mono font-medium hover:underline' onClick={() => onOpenAgent(e.agentId!)}>
              {e.agentName}
            </button>
            {e.text.slice(e.agentName.length)}
          </>
        ) : (
          e.text
        )}
      </p>
      <time className='text-muted-foreground shrink-0 font-mono text-[11px] tabular-nums' dateTime={e.at}>
        {clock(e.at)}
      </time>
    </li>
  );
}
