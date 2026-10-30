import { ArrowLeftIcon, BotIcon, FolderIcon, MessageSquareIcon, UserIcon, WrenchIcon } from 'lucide-react';
import type { Agent } from '@shared/protocol';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/common/primitives';
import { AgentAvatar, StatusPill } from '@/components/common/agent';
import { clock, compact, modelLabel, relativeTime, totalTokens, uptime, usd } from '@/lib/format';
import { sortAgents, threadsOf, type HubState } from '@/lib/live';
import { cn } from '@/lib/utils';

export function AgentsView({
  state,
  selected,
  now,
  onSelect,
  onOpenThread,
}: {
  state: HubState;
  selected: string | null;
  now: number;
  onSelect: (id: string | null) => void;
  onOpenThread: (id: string) => void;
}) {
  const agent = selected ? state.agents[selected] : undefined;
  if (agent) return <AgentDetail state={state} agent={agent} now={now} onBack={() => onSelect(null)} onOpenThread={onOpenThread} />;

  const agents = sortAgents(Object.values(state.agents));
  const live = agents.filter((a) => a.status !== 'offline');
  const past = agents.filter((a) => a.status === 'offline');

  if (!agents.length) {
    return (
      <EmptyState
        className='py-20'
        icon={<BotIcon />}
        title='No sessions yet'
        body={
          <>
            Start Claude Code with KalHub set up (<code className='font-mono'>kalhub init</code>), and each session shows up here with
            a name.
          </>
        }
      />
    );
  }

  return (
    <div className='space-y-6'>
      <Grid title={`Online · ${live.length}`} agents={live} now={now} onSelect={onSelect} />
      {past.length > 0 && <Grid title={`Earlier sessions · ${past.length}`} agents={past.slice(0, 24)} now={now} onSelect={onSelect} />}
    </div>
  );
}

function Grid({ title, agents, now, onSelect }: { title: string; agents: Agent[]; now: number; onSelect: (id: string) => void }) {
  return (
    <section>
      <h2 className='text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase'>{title}</h2>
      {agents.length === 0 ? (
        <p className='text-muted-foreground rounded-xl border border-dashed p-4 text-sm'>No session is online right now.</p>
      ) : (
        <div className='grid gap-3 sm:grid-cols-2 xl:grid-cols-3'>
          {agents.map((a) => (
            <AgentCard key={a.id} agent={a} now={now} onClick={() => onSelect(a.id)} />
          ))}
        </div>
      )}
    </section>
  );
}

function AgentCard({ agent: a, now, onClick }: { agent: Agent; now: number; onClick: () => void }) {
  return (
    <button
      type='button'
      onClick={onClick}
      className={cn(
        'bg-card hover:border-foreground/25 flex flex-col gap-3 rounded-xl border p-3.5 text-left transition-colors',
        a.status === 'offline' && 'opacity-70',
      )}
    >
      <div className='flex items-start gap-3'>
        <AgentAvatar name={a.name} status={a.status} />
        <div className='min-w-0 flex-1'>
          <div className='flex items-center gap-2'>
            <span className='truncate font-mono text-sm font-semibold'>{a.name}</span>
            <StatusPill status={a.status} className='ml-auto' />
          </div>
          <p className='text-muted-foreground mt-0.5 flex items-center gap-1 truncate text-xs'>
            <FolderIcon className='size-3 shrink-0' /> {a.project}
            <span className='mx-1'>·</span>
            <UserIcon className='size-3 shrink-0' /> {a.account}
          </p>
        </div>
      </div>

      <p className='line-clamp-2 min-h-10 text-sm leading-snug'>
        {a.currentTool ? (
          <span className='inline-flex items-center gap-1'>
            <WrenchIcon className='text-coral size-3.5' /> Running <span className='font-mono'>{a.currentTool}</span>
          </span>
        ) : (
          (a.about ?? a.title ?? a.lastPrompt ?? <span className='text-muted-foreground'>No activity yet</span>)
        )}
      </p>

      <dl className='text-muted-foreground grid grid-cols-4 gap-2 border-t pt-2.5 text-[11px]'>
        <Stat label='Model' value={modelLabel(a.model)} />
        <Stat label='Tokens' value={compact(totalTokens(a.usage))} />
        <Stat label='Cost' value={usd(a.costUSD)} />
        <Stat label={a.status === 'offline' ? 'Seen' : 'Active'} value={relativeTime(a.lastActivityAt ?? a.lastSeenAt, now)} />
      </dl>
      {!a.mcp && <p className='text-muted-foreground -mt-1 text-[11px]'>Hooks only: this session can't send or receive messages.</p>}
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className='min-w-0'>
      <dt>{label}</dt>
      <dd className='text-foreground truncate font-medium tabular-nums'>{value}</dd>
    </div>
  );
}

function AgentDetail({
  state,
  agent: a,
  now,
  onBack,
  onOpenThread,
}: {
  state: HubState;
  agent: Agent;
  now: number;
  onBack: () => void;
  onOpenThread: (id: string) => void;
}) {
  const events = state.events.filter((e) => e.agentId === a.id).slice(-200).reverse();
  const threads = threadsOf(state.messages).filter((t) => t.messages.some((m) => m.from === a.id || m.to === a.id));
  const u = a.usage;

  return (
    <div className='space-y-4'>
      <Button variant='ghost' size='sm' onClick={onBack} className='-ml-2'>
        <ArrowLeftIcon /> All sessions
      </Button>

      <div className='bg-card flex flex-wrap items-start gap-4 rounded-xl border p-4'>
        <AgentAvatar name={a.name} status={a.status} className='size-12 text-sm' />
        <div className='min-w-0 flex-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <h2 className='font-mono text-lg font-semibold'>{a.name}</h2>
            <StatusPill status={a.status} />
            {a.mcp && (
              <span className='bg-muted rounded px-1.5 text-[10.5px] font-medium'>{a.channel ? 'channel live' : 'prompt fallback'}</span>
            )}
          </div>
          {(a.about || a.title) && <p className='mt-1 text-sm'>{a.about ?? a.title}</p>}
          <p className='text-muted-foreground mt-1 truncate font-mono text-xs' title={a.cwd}>
            {a.cwd}
          </p>
        </div>
      </div>

      <dl className='grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6'>
        <Fact label='Account' value={a.account} />
        <Fact label='Model' value={modelLabel(a.model)} />
        <Fact label='Cost' value={usd(a.costUSD)} />
        <Fact label='Uptime' value={uptime(a, now)} />
        <Fact label='Permission mode' value={a.permissionMode ?? '—'} />
        <Fact label='Claude Code' value={a.client?.version ?? '—'} />
        <Fact label='Input tokens' value={compact(u?.input)} />
        <Fact label='Output tokens' value={compact(u?.output)} />
        <Fact label='Cache read' value={compact(u?.cacheRead)} />
        <Fact label='Cache write' value={compact(u?.cacheWrite)} />
        <Fact label='Lines +/−' value={a.linesAdded !== undefined ? `+${a.linesAdded} / −${a.linesRemoved ?? 0}` : '—'} />
        <Fact label='Session' value={a.sessionName ?? a.sessionId?.slice(0, 8) ?? '—'} />
      </dl>

      {a.lastPrompt && (
        <div className='bg-card rounded-xl border p-3'>
          <p className='text-muted-foreground text-xs font-medium'>Last prompt</p>
          <p className='mt-1 text-sm'>{a.lastPrompt}</p>
        </div>
      )}

      <div className='grid gap-4 lg:grid-cols-[1fr_20rem]'>
        <section className='bg-card rounded-xl border'>
          <h3 className='border-b px-3 py-2 text-sm font-semibold'>Timeline</h3>
          {events.length === 0 ? (
            <p className='text-muted-foreground p-4 text-sm'>No activity recorded yet.</p>
          ) : (
            <ol className='max-h-[32rem] overflow-y-auto'>
              {events.map((e) => (
                <li key={e.id} className='flex gap-3 border-b px-3 py-1.5 text-sm last:border-0'>
                  <time className='text-muted-foreground shrink-0 font-mono text-[11px] leading-5 whitespace-nowrap tabular-nums'>{clock(e.at)}</time>
                  <span className='min-w-0 flex-1 break-words'>{e.text}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className='bg-card rounded-xl border'>
          <h3 className='border-b px-3 py-2 text-sm font-semibold'>Conversations</h3>
          {threads.length === 0 ? (
            <p className='text-muted-foreground p-4 text-sm'>No messages yet.</p>
          ) : (
            <ul>
              {threads.map((t) => (
                <li key={t.id}>
                  <button type='button' onClick={() => onOpenThread(t.id)} className='hover:bg-muted/50 flex w-full items-start gap-2 border-b px-3 py-2 text-left last:border-0'>
                    <MessageSquareIcon className='text-muted-foreground mt-0.5 size-3.5 shrink-0' />
                    <span className='min-w-0 flex-1'>
                      <span className='block truncate font-mono text-xs font-medium'>{t.participants.filter((p) => p !== a.name).join(', ')}</span>
                      <span className='text-muted-foreground line-clamp-1 text-xs'>{t.last.text}</span>
                    </span>
                    <span className='text-muted-foreground text-[11px]'>{relativeTime(t.last.createdAt, now)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className='bg-card min-w-0 rounded-lg border px-3 py-2'>
      <dt className='text-muted-foreground text-[11px]'>{label}</dt>
      <dd className='truncate text-sm font-medium tabular-nums' title={value}>
        {value}
      </dd>
    </div>
  );
}
