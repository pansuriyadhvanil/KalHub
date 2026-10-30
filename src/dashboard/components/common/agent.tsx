import type { AgentStatus } from '@shared/protocol';
import { avatarClass, initials } from '@/lib/format';
import { cn } from '@/lib/utils';

export function AgentAvatar({ name, status, className }: { name: string; status?: AgentStatus; className?: string }) {
  return (
    <span className={cn('relative inline-flex size-9 shrink-0', className)}>
      <span
        className={cn(
          'flex size-full items-center justify-center rounded-full text-xs font-semibold tracking-tight',
          avatarClass(name),
          status === 'offline' && 'opacity-50 grayscale',
        )}
        aria-hidden
      >
        {initials(name)}
      </span>
      {status && (
        <span
          className={cn('ring-background absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2', DOT[status])}
          title={LABEL[status]}
        />
      )}
    </span>
  );
}

const DOT: Record<AgentStatus, string> = {
  busy: 'bg-coral animate-pulse',
  online: 'bg-mint',
  idle: 'bg-mint',
  offline: 'bg-muted-foreground/40',
};

const LABEL: Record<AgentStatus, string> = { busy: 'Working', online: 'Online', idle: 'Idle', offline: 'Offline' };

const PILL: Record<AgentStatus, string> = {
  busy: 'bg-coral-soft text-foreground',
  online: 'bg-mint-soft text-foreground',
  idle: 'bg-muted text-muted-foreground',
  offline: 'bg-muted text-muted-foreground',
};

export function StatusPill({ status, className }: { status: AgentStatus; className?: string }) {
  return (
    <span className={cn('inline-flex h-5 shrink-0 items-center gap-1 rounded px-1.5 text-[10.5px] font-medium', PILL[status], className)}>
      <span className={cn('size-1.5 rounded-full', DOT[status])} />
      {LABEL[status]}
    </span>
  );
}
