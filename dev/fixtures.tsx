/**
 * Every dashboard state side by side, from static data (dev/fixtures.json is
 * a snapshot of scripts/demo.mjs; scripts/smoke.mjs uses it too). Real
 * components, no hub needed: Dashboard is a pure view. `npm run fixtures`.
 */
import { StrictMode, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import type { Snapshot } from '@shared/protocol';
import '@/styles/theme.css';
import { applyTheme, type ThemePref } from '@/lib/theme';
import { fromSnapshot, type HubState } from '@/lib/live';
import { Dashboard, type Connection, type DashboardProps, type Tab } from '@/Dashboard';
import { Splash } from '@/splash/Splash';
import fx from './fixtures.json';

const snapshot = fx as unknown as Snapshot;
const full = fromSnapshot(snapshot);
const NOW = Date.parse(snapshot.events[snapshot.events.length - 1]!.at) + 60_000;
const empty: HubState = { ...full, agents: {}, messages: {}, events: [] };
const busyAgent = Object.values(full.agents).find((a) => a.status === 'busy')!.id;

type Variant = { title: string; note?: string; state?: HubState | null; connection?: Connection } & Partial<
  Pick<DashboardProps, 'tab' | 'agent' | 'thread' | 'feedPaused'>
>;

const VARIANTS: Variant[] = [
  { title: 'Live feed', note: 'every session’s activity' },
  { title: 'Live feed paused' , feedPaused: true },
  { title: 'Sessions', tab: 'agents', note: 'online + earlier' },
  { title: 'Session detail', tab: 'agents', agent: busyAgent },
  { title: 'Conversations', tab: 'conversations', note: 'broadcast thread collapsed' },
  { title: 'Conversation', tab: 'conversations', thread: Object.values(full.messages).find((m) => m.replyTo)!.threadId, note: 'with acks + summaries' },
  { title: 'Settings', tab: 'settings' },
  { title: 'Empty', note: 'hub up, no sessions yet', state: empty },
  { title: 'Empty sessions', tab: 'agents', state: empty },
  { title: 'Loading', state: null },
  { title: 'Hub offline', connection: 'reconnecting' },
  { title: 'Signed out', note: 'opened without the token link', connection: 'signed_out', state: null },
];

function Frame({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <figure style={{ margin: 0 }}>
      <figcaption style={{ font: '600 12px/1.4 system-ui', marginBottom: 6, color: 'var(--muted-foreground)' }}>
        {title}
        {note && <span style={{ fontWeight: 400 }}> · {note}</span>}
      </figcaption>
      {/* transform keeps position:fixed children (splash, menus) inside the frame */}
      <div
        className='bg-background text-foreground'
        style={{ width: 1100, height: 720, border: '1px solid var(--border)', borderRadius: 12, overflow: 'auto', transform: 'translateZ(0)', position: 'relative' }}
      >
        {children}
      </div>
    </figure>
  );
}

function DashboardFrame(v: Variant & { theme: ThemePref; onTheme: (t: ThemePref) => void }) {
  const [tab, setTab] = useState<Tab>(v.tab ?? 'live');
  const [agent, setAgent] = useState<string | null>(v.agent ?? null);
  const [thread, setThread] = useState<string | null>(v.thread ?? null);
  return (
    <Frame title={v.title} note={v.note}>
      <Dashboard
        state={v.state === undefined ? full : v.state}
        connection={v.connection ?? 'live'}
        tab={tab}
        agent={agent}
        thread={thread}
        now={NOW}
        theme={v.theme}
        feedPaused={v.feedPaused}
        onTab={setTab}
        onAgent={setAgent}
        onThread={setThread}
        onTheme={v.onTheme}
        onCapturePrompts={(on) => console.log('[fixture] capturePrompts', on)}
      />
    </Frame>
  );
}

function SplashFrame() {
  const [run, setRun] = useState(0);
  return (
    <Frame title='Splash' note='every load; same as KalNote'>
      <Splash key={run} preview />
      <button
        onClick={() => setRun((r) => r + 1)}
        style={{ position: 'absolute', bottom: 12, right: 12, zIndex: 200, font: '600 12px system-ui', padding: '6px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--card)', color: 'var(--foreground)', cursor: 'pointer' }}
      >
        Replay
      </button>
    </Frame>
  );
}

function Fixtures() {
  const [theme, setTheme] = useState<ThemePref>('light');
  const onTheme = (t: ThemePref) => {
    setTheme(t);
    applyTheme(t);
  };
  return (
    <div style={{ padding: 24, display: 'grid', gap: 28, justifyContent: 'center' }}>
      <h1 style={{ font: '600 18px system-ui', margin: 0 }}>KalHub dashboard fixtures</h1>
      <SplashFrame />
      {VARIANTS.map((v) => (
        <DashboardFrame key={v.title} {...v} theme={theme} onTheme={onTheme} />
      ))}
    </div>
  );
}

applyTheme('light');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Fixtures />
  </StrictMode>,
);
