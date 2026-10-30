import { ActivityIcon, BotIcon, KeyRoundIcon, MessagesSquareIcon, MoonIcon, SettingsIcon, SunIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CopyButton } from '@/components/common/CopyButton';
import { KalkiMark } from '@/components/common/KalkiMark';
import { ListSkeleton } from '@/components/common/ListSkeleton';
import { EmptyState } from '@/components/common/primitives';
import { usd } from '@/lib/format';
import type { HubState } from '@/lib/live';
import type { ThemePref } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { AgentsView } from './features/agents/AgentsView';
import { ConversationsView } from './features/conversations/ConversationsView';
import { LiveFeed } from './features/live/LiveFeed';
import { SettingsView } from './features/settings/SettingsView';

export type Tab = 'live' | 'agents' | 'conversations' | 'settings';
export type Connection = 'connecting' | 'live' | 'reconnecting' | 'signed_out';

export type DashboardProps = {
  /** null until the first snapshot arrives. */
  state: HubState | null;
  connection: Connection;
  tab: Tab;
  agent: string | null;
  thread: string | null;
  now: number;
  theme: ThemePref;
  onTab: (t: Tab) => void;
  onAgent: (id: string | null) => void;
  onThread: (id: string) => void;
  onTheme: (t: ThemePref) => void;
  onCapturePrompts: (on: boolean) => void;
  /** Fixtures only: start the live feed paused. */
  feedPaused?: boolean;
};

const CONNECTION: Record<Connection, { label: string; dot: string }> = {
  connecting: { label: 'Connecting…', dot: 'bg-gold animate-pulse' },
  live: { label: 'Live', dot: 'bg-mint ring-2 ring-mint/30' },
  reconnecting: { label: 'Hub offline, retrying…', dot: 'bg-destructive animate-pulse' },
  signed_out: { label: 'Signed out', dot: 'bg-muted-foreground/50' },
};

/**
 * The whole dashboard as a pure view: state in, callbacks out. App.tsx feeds
 * it from the hub; dev/fixtures.tsx feeds it static data.
 */
export function Dashboard(p: DashboardProps) {
  const s = p.state;
  const agents = s ? Object.values(s.agents) : [];
  const online = agents.filter((a) => a.status !== 'offline').length;
  const busy = agents.filter((a) => a.status === 'busy').length;
  const messages = s ? Object.keys(s.messages).length : 0;
  const cost = agents.reduce((sum, a) => sum + (a.costUSD ?? 0), 0);
  const c = CONNECTION[p.connection];
  const dark = p.theme === 'dark' || (p.theme === 'system' && typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);

  return (
    <Tabs value={p.tab} onValueChange={(v) => p.onTab(v as Tab)} className='flex min-h-full flex-col gap-0'>
      <header className='bg-background/90 sticky top-0 z-20 border-b backdrop-blur'>
        <div className='mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6'>
          <div className='flex items-center gap-2.5'>
            <span data-logo-target className='flex size-7 shrink-0'>
              <KalkiMark className='size-7' />
            </span>
            <h1 className='text-base font-semibold tracking-tight'>KalHub</h1>
            <span className='text-muted-foreground hidden items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[11px] font-medium sm:inline-flex'>
              <span className={cn('size-2 rounded-full', c.dot)} />
              {c.label}
            </span>
          </div>

          {s && (
            <dl className='text-muted-foreground order-3 flex w-full gap-4 text-xs sm:order-none sm:ml-auto sm:w-auto'>
              <Metric label='online' value={String(online)} />
              <Metric label='working' value={String(busy)} />
              <Metric label='messages' value={String(messages)} />
              <Metric label='spent' value={usd(cost)} />
            </dl>
          )}

          <Button
            variant='ghost'
            size='icon-sm'
            className={cn(!s && 'ml-auto')}
            aria-label='Toggle theme'
            onClick={() => p.onTheme(dark ? 'light' : 'dark')}
          >
            {dark ? <SunIcon /> : <MoonIcon />}
          </Button>
        </div>

        {p.connection !== 'signed_out' && (
          <div className='mx-auto max-w-7xl px-4 pb-2 sm:px-6'>
            <TabsList className='h-9'>
              <TabsTrigger value='live' className='px-3'>
                <ActivityIcon /> Live
              </TabsTrigger>
              <TabsTrigger value='agents' className='px-3'>
                <BotIcon /> Sessions
                {online > 0 && <span className='bg-foreground/10 rounded px-1 text-[10px] tabular-nums'>{online}</span>}
              </TabsTrigger>
              <TabsTrigger value='conversations' className='px-3'>
                <MessagesSquareIcon /> Conversations
              </TabsTrigger>
              <TabsTrigger value='settings' className='px-3'>
                <SettingsIcon /> Settings
              </TabsTrigger>
            </TabsList>
          </div>
        )}
      </header>

      <main className='mx-auto w-full max-w-7xl flex-1 px-4 py-4 sm:px-6'>
        {p.connection === 'signed_out' ? (
          <SignedOut />
        ) : !s ? (
          <ListSkeleton rows={6} />
        ) : (
          <>
            <TabsContent value='live' className='h-[calc(100vh-11rem)] min-h-96'>
              <LiveFeed state={s} initialPaused={p.feedPaused} onOpenAgent={(id) => (p.onAgent(id), p.onTab('agents'))} />
            </TabsContent>
            <TabsContent value='agents'>
              <AgentsView
                state={s}
                selected={p.agent}
                now={p.now}
                onSelect={p.onAgent}
                onOpenThread={(id) => (p.onThread(id), p.onTab('conversations'))}
              />
            </TabsContent>
            <TabsContent value='conversations' className='h-[calc(100vh-11rem)]'>
              <ConversationsView
                state={s}
                selected={p.thread}
                now={p.now}
                onSelect={p.onThread}
                onOpenAgent={(id) => (p.onAgent(id), p.onTab('agents'))}
              />
            </TabsContent>
            <TabsContent value='settings'>
              <SettingsView state={s} theme={p.theme} onTheme={p.onTheme} onCapturePrompts={p.onCapturePrompts} />
            </TabsContent>
          </>
        )}
      </main>

      <footer className='text-muted-foreground border-t px-4 py-2.5 text-center text-[11px]'>
        Powered by{' '}
        <a
          href='https://www.kalkisolutions.com/?utm_source=kalhub&utm_medium=dashboard&utm_campaign=powered_by'
          target='_blank'
          rel='noreferrer'
          className='hover:text-foreground underline underline-offset-2'
        >
          Kalki Solutions
        </a>
      </footer>
    </Tabs>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className='flex items-baseline gap-1'>
      <dd className='text-foreground text-sm font-semibold tabular-nums'>{value}</dd>
      <dt>{label}</dt>
    </div>
  );
}

function SignedOut() {
  return (
    <EmptyState
      className='py-24'
      icon={<KeyRoundIcon />}
      title='Open the dashboard from your terminal'
      body='For safety the dashboard needs a one-time link with your hub token. Run this, and it opens signed in:'
    >
      <div className='bg-muted flex items-center gap-2 rounded-lg py-1 pr-1 pl-3'>
        <code className='font-mono text-sm'>kalhub dashboard</code>
        <CopyButton variant='ghost' size='icon-sm' title='Copy command' onCopy={() => navigator.clipboard.writeText('kalhub dashboard')} />
      </div>
    </EmptyState>
  );
}
