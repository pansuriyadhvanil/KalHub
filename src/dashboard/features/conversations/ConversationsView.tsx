import { useMemo, useState } from 'react';
import { BanIcon, CheckCheckIcon, CheckIcon, ClockIcon, MessagesSquareIcon, SearchIcon } from 'lucide-react';
import type { Message } from '@shared/protocol';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/common/primitives';
import { AgentAvatar } from '@/components/common/agent';
import { clock, relativeTime } from '@/lib/format';
import { threadsOf, type HubState } from '@/lib/live';
import { cn } from '@/lib/utils';

/** Every conversation between sessions: thread list + the open thread as chat. */
export function ConversationsView({
  state,
  selected,
  now,
  onSelect,
  onOpenAgent,
}: {
  state: HubState;
  selected: string | null;
  now: number;
  onSelect: (id: string) => void;
  onOpenAgent: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const threads = useMemo(() => threadsOf(state.messages), [state.messages]);
  const q = query.trim().toLowerCase();
  const visible = q
    ? threads.filter((t) => t.participants.some((p) => p.includes(q)) || t.messages.some((m) => m.text.toLowerCase().includes(q)))
    : threads;
  const open = threads.find((t) => t.id === selected) ?? visible[0];

  if (!threads.length) {
    return (
      <EmptyState
        className='py-20'
        icon={<MessagesSquareIcon />}
        title='No conversations yet'
        body='Ask a session to message another one (for example: “tell the hrms session the API is ready”) and the whole thread shows up here.'
      />
    );
  }

  const byId = (id: string) => state.agents[id];

  return (
    <div className='grid h-full min-h-[28rem] gap-3 md:grid-cols-[18rem_1fr]'>
      <aside className='bg-card flex min-h-0 flex-col rounded-xl border'>
        <div className='relative border-b p-2'>
          <SearchIcon className='text-muted-foreground absolute top-1/2 left-4 size-3.5 -translate-y-1/2' />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder='Search messages or names' className='pl-7' />
        </div>
        <ul className='min-h-0 flex-1 overflow-y-auto'>
          {visible.map((t) => (
            <li key={t.id}>
              <button
                type='button'
                onClick={() => onSelect(t.id)}
                className={cn('hover:bg-muted/50 w-full border-b px-3 py-2.5 text-left', open?.id === t.id && 'bg-muted')}
              >
                <span className='flex items-center gap-2'>
                  <span className='min-w-0 flex-1 truncate font-mono text-xs font-medium'>{t.participants.join(' ↔ ')}</span>
                  <span className='text-muted-foreground text-[11px]'>{relativeTime(t.last.createdAt, now)}</span>
                </span>
                <span className='text-muted-foreground mt-0.5 line-clamp-2 text-xs'>{t.last.text}</span>
                <span className='text-muted-foreground mt-1 block text-[10.5px]'>
                  {t.messages.length} message{t.messages.length === 1 ? '' : 's'}
                </span>
              </button>
            </li>
          ))}
          {visible.length === 0 && <li className='text-muted-foreground p-4 text-center text-xs'>No conversation matches.</li>}
        </ul>
      </aside>

      <section className='bg-card flex min-h-0 flex-col rounded-xl border'>
        {open && (
          <>
            <header className='border-b px-4 py-2.5'>
              <p className='font-mono text-sm font-semibold'>{open.participants.join(' ↔ ')}</p>
              <p className='text-muted-foreground text-[11px]'>
                Thread {open.id} · started {relativeTime(open.messages[0]!.createdAt, now)}
              </p>
            </header>
            <ol className='min-h-0 flex-1 space-y-3 overflow-y-auto p-4'>
              {collapse(open.messages).map(({ message: m, to }, i, list) => {
                // The thread's first sender sits on the left, everyone else on the right.
                const left = m.from === open.messages[0]!.from;
                return (
                  <Bubble
                    key={m.id}
                    message={m}
                    to={to}
                    left={left}
                    showName={i === 0 || list[i - 1]!.message.from !== m.from}
                    status={byId(m.from)?.status}
                    onOpenAgent={() => onOpenAgent(m.from)}
                  />
                );
              })}
            </ol>
          </>
        )}
      </section>
    </div>
  );
}

/** A message to everyone ("*") is stored once per recipient: show it once. */
function collapse(messages: Message[]): { message: Message; to: string[] }[] {
  const out: { message: Message; to: string[] }[] = [];
  for (const m of messages) {
    const prev = out[out.length - 1];
    if (prev && prev.message.from === m.from && prev.message.text === m.text && prev.message.createdAt.slice(0, 19) === m.createdAt.slice(0, 19)) {
      prev.to.push(m.toName);
    } else out.push({ message: m, to: [m.toName] });
  }
  return out;
}

const STATUS_ICON: Record<Message['status'], { Icon: typeof CheckIcon; label: string }> = {
  sent: { Icon: ClockIcon, label: 'Queued: the recipient is offline' },
  delivered: { Icon: CheckIcon, label: 'Delivered to the session' },
  received: { Icon: CheckCheckIcon, label: 'Claude acknowledged it' },
  done: { Icon: CheckCheckIcon, label: 'Done' },
  blocked: { Icon: BanIcon, label: 'Blocked' },
};

function Bubble({
  message: m,
  to,
  left,
  showName,
  status,
  onOpenAgent,
}: {
  message: Message;
  to: string[];
  left: boolean;
  showName: boolean;
  status?: import('@shared/protocol').AgentStatus;
  onOpenAgent: () => void;
}) {
  const s = STATUS_ICON[m.status];
  return (
    <li className={cn('flex items-start gap-2', !left && 'flex-row-reverse')}>
      {/* Level with the bubble, below the name line when there is one. */}
      <button type='button' onClick={onOpenAgent} className={cn(showName ? 'mt-6' : 'invisible')} aria-label={`Open ${m.fromName}`}>
        <AgentAvatar name={m.fromName} status={status} className='size-7 text-[10px]' />
      </button>
      <div className={cn('flex max-w-[78%] flex-col gap-1', !left && 'items-end')}>
        {showName && (
          <span className='text-muted-foreground font-mono text-[11px]'>
            {m.fromName} → {to.length > 1 ? `everyone (${to.join(', ')})` : to[0]}
          </span>
        )}
        <div
          className={cn(
            'rounded-2xl px-3 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap',
            left ? 'bg-muted rounded-bl-sm' : 'bg-coral-soft rounded-br-sm',
            m.status === 'blocked' && 'border-destructive/40 border border-dashed opacity-70',
          )}
        >
          {m.text}
        </div>
        <span className='text-muted-foreground flex items-center gap-1 text-[10.5px]' title={s.label}>
          {clock(m.createdAt)}
          <s.Icon className={cn('size-3', m.status === 'done' && 'text-mint', m.status === 'blocked' && 'text-destructive')} />
          {m.status === 'blocked' && <span className='text-destructive'>{m.blockedReason}</span>}
          {m.via === 'hook' && <span>· via prompt</span>}
        </span>
        {m.summary && (
          <span className='bg-mint-soft rounded-md px-2 py-1 text-xs'>
            <CheckCheckIcon className='mr-1 inline size-3' />
            {m.summary}
          </span>
        )}
      </div>
    </li>
  );
}
