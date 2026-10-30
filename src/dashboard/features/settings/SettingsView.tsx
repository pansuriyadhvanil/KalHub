import type { ReactNode } from 'react';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { CopyButton } from '@/components/common/CopyButton';
import type { ThemePref } from '@/lib/theme';
import type { HubState } from '@/lib/live';
import { cn } from '@/lib/utils';

const COMMANDS: { label: string; cmd: string }[] = [
  { label: 'Install', cmd: 'npm install -g kalhub' },
  { label: 'Set up a Claude account (once per account)', cmd: 'kalhub init' },
  { label: 'Set up a second account', cmd: 'CLAUDE_CONFIG_DIR=~/.claude-work kalhub init' },
  { label: 'Start Claude Code with live messages', cmd: 'claude --dangerously-load-development-channels server:kalhub' },
  { label: 'Open this dashboard', cmd: 'kalhub dashboard' },
  { label: 'Check the hub from a terminal', cmd: 'kalhub status' },
];

export function SettingsView({
  state,
  theme,
  onTheme,
  onCapturePrompts,
}: {
  state: HubState;
  theme: ThemePref;
  onTheme: (t: ThemePref) => void;
  onCapturePrompts: (on: boolean) => void;
}) {
  return (
    <div className='mx-auto max-w-2xl space-y-6'>
      <Section title='Privacy'>
        <label className='flex items-start gap-3'>
          <Switch checked={state.capturePrompts} onCheckedChange={(v) => onCapturePrompts(!!v)} className='mt-0.5' />
          <span>
            <Label className='text-sm'>Record prompts and tool details</Label>
            <span className='text-muted-foreground block text-xs leading-relaxed'>
              Shows each session's latest prompt and what its tools ran (commands, file paths). Off: the dashboard only shows that a
              prompt or tool happened. Everything stays on this machine in <code className='font-mono'>~/.kalhub</code>.
            </span>
          </span>
        </label>
      </Section>

      <Section title='Appearance'>
        <div className='bg-muted inline-flex rounded-lg p-0.5'>
          {(['light', 'dark', 'system'] as const).map((t) => (
            <button
              key={t}
              type='button'
              onClick={() => onTheme(t)}
              className={cn('rounded-md px-3 py-1 text-xs font-medium capitalize', theme === t ? 'bg-background shadow-sm' : 'text-muted-foreground')}
            >
              {t}
            </button>
          ))}
        </div>
      </Section>

      <Section title='Commands'>
        <ul className='divide-y rounded-lg border'>
          {COMMANDS.map((c) => (
            <li key={c.cmd} className='flex items-center gap-2 px-3 py-2'>
              <span className='min-w-0 flex-1'>
                <span className='text-muted-foreground block text-xs'>{c.label}</span>
                <code className='block truncate font-mono text-xs'>{c.cmd}</code>
              </span>
              <CopyButton variant='ghost' size='icon-sm' title='Copy command' onCopy={() => navigator.clipboard.writeText(c.cmd)} />
            </li>
          ))}
        </ul>
      </Section>

      <p className='text-muted-foreground text-xs'>
        KalHub {state.version} · hub up since {new Date(state.startedAt).toLocaleString()}
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className='space-y-3'>
      <h2 className='text-sm font-semibold tracking-tight'>{title}</h2>
      {children}
    </section>
  );
}
