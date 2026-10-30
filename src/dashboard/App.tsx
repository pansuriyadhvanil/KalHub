import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveUpdate } from '@shared/protocol';
import { applyUpdate, type HubState } from '@/lib/live';
import { applyTheme, currentTheme, type ThemePref } from '@/lib/theme';
import { Dashboard, type Connection, type Tab } from './Dashboard';
import { holdSplash } from './splash/runtime';

/** Swaps the one-time token in /login#<token> for a session cookie, then drops it from the URL. */
async function login(): Promise<void> {
  if (location.pathname !== '/login') return;
  const token = decodeURIComponent(location.hash.slice(1));
  history.replaceState(null, '', '/');
  if (!token) return;
  await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
}

/**
 * Data container: signs in, follows the hub's live stream, and hands state to
 * the pure Dashboard view. The splash holds until the first snapshot.
 */
export function App() {
  const [state, setState] = useState<HubState | null>(null);
  const [connection, setConnection] = useState<Connection>('connecting');
  const [tab, setTab] = useState<Tab>('live');
  const [agent, setAgent] = useState<string | null>(null);
  const [thread, setThread] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemePref>(currentTheme());
  const [now, setNow] = useState(Date.now());
  const release = useRef<(() => void) | null>(null);

  const connect = useCallback(() => {
    // EventSource can't show a 401, so check the session first.
    let es: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let closed = false;
    const open = async () => {
      try {
        const res = await fetch('/api/state', { cache: 'no-store' });
        if (res.status === 401) {
          setConnection('signed_out');
          release.current?.();
          return;
        }
      } catch {
        setConnection('reconnecting');
        retry = setTimeout(open, 2000);
        return;
      }
      if (closed) return;
      es = new EventSource('/api/events');
      es.onmessage = (e) => {
        const u = JSON.parse(e.data) as LiveUpdate;
        setState((s) => applyUpdate(s, u));
        if (u.kind === 'snapshot') {
          setConnection('live');
          release.current?.();
        }
      };
      es.onerror = () => {
        es?.close();
        setConnection('reconnecting');
        retry = setTimeout(open, 2000);
      };
    };
    void open();
    return () => {
      closed = true;
      es?.close();
      clearTimeout(retry);
    };
  }, []);

  useEffect(() => {
    release.current = holdSplash();
    let stop = () => {};
    void login().finally(() => (stop = connect()));
    return () => stop();
  }, [connect]);

  // Relative times ("2m ago") tick.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  return (
    <Dashboard
      state={state}
      connection={connection}
      tab={tab}
      agent={agent}
      thread={thread}
      now={now}
      theme={theme}
      onTab={setTab}
      onAgent={setAgent}
      onThread={setThread}
      onTheme={(t) => {
        setTheme(t);
        applyTheme(t);
      }}
      onCapturePrompts={(on) => {
        void fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ capturePrompts: on }) });
      }}
    />
  );
}
