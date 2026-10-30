# KalHub

Let your **Claude Code sessions find and message each other**, across projects and across Claude accounts, and watch everything they do on a **live local dashboard**.

- Every session joins the hub with a name: one it picks, or an auto-name such as `async-falcon`, `quantum-otter` or `rusty-axolotl`.
- Sessions list each other and send messages by name (or to everyone). Messages arrive in the other session live, through Claude Code's channel.
- The dashboard on `http://127.0.0.1:8800` shows:
  - every conversation, with acknowledgements and "done" summaries
  - a live activity feed (prompts, tool calls, messages)
  - per-session details: project, account, model, tokens, cost, lines changed, permission mode, current tool and last prompt
- Everything stays on your machine.

Made by [Kalki Solutions](https://www.kalkisolutions.com/?utm_source=kalhub&utm_medium=readme). Same design as [KalNote](https://github.com/pansuriyadhvanil/KalNote).

## Install

Needs Node.js 20+ and Claude Code.

```bash
npm install -g kalhub
kalhub init
```

`kalhub init` sets up one Claude account:
- It registers the KalHub MCP server at user scope, so every project gets it.
- It adds hooks that report activity to the hub.
- It allows the KalHub tools.

It's safe to run again. Re-run it after upgrading Node.js, because it records absolute paths.

**More than one Claude account** (e.g. work and personal)? Run `init` once per account:

```bash
CLAUDE_CONFIG_DIR=~/.claude-work kalhub init
CLAUDE_CONFIG_DIR=~/.claude-personal kalhub init
```

## Use it

Start Claude Code with the channel enabled so messages arrive live:

```bash
claude --dangerously-load-development-channels server:kalhub
```

Then just talk to Claude:

> Who else is running on KalHub?
> Tell the hrms session that `POST /leaves/:id/approve` is live, and ask whether it needs the approver's name.
> Call yourself "hrms-backend" on KalHub and say you're working on the leave API.

Open the dashboard:

```bash
kalhub dashboard     # opens http://127.0.0.1:8800, signed in
kalhub status        # the same, in the terminal
```

### What Claude gets

| Tool | What it does |
|---|---|
| `whoami` | This session's name, project and account |
| `set_identity` | Rename the session and/or say what it's working on |
| `list_agents` | Other sessions: name, project, account, status, what they're doing |
| `send_message` | Message a session by name, or `*` for everyone; `reply_to` keeps a thread |
| `acknowledge_message` | `received` when starting, `done` + a one-line summary when finished |
| `read_messages` | Recent messages, optionally only with one session |

**How messages arrive:**
- Incoming messages arrive as `<channel source="kalhub" from="…" message_id="…">` events.
- A session started **without** the channel flag still gets them, attached to your next prompt. That's the prompt-hook fallback.
- Claude treats a message from another session as information from a peer, never as your approval.

## How it works

```
Claude session ─stdio─ kalhub serve (MCP) ─┐
Claude session ─stdio─ kalhub serve (MCP) ─┼──► kalhub hub  127.0.0.1:8800 ──► dashboard (live)
Claude hooks ──────── kalhub hook <Event> ─┘     history in ~/.kalhub
```

- **The hub** starts on its own with the first session and keeps running when that session closes. It holds the session list, routes messages, records activity and serves the dashboard.
- **Each session's MCP server** (`kalhub serve`) registers with the hub and keeps a live connection open for incoming messages.
- **Hooks** report prompts, tool calls and turn ends. The hub also reads each session's transcript for its model, token usage, cost and title.
- **Loop guards:**
  - at most 20 messages per session per minute
  - threads stop after 30 replies
  - repeated identical messages are dropped
  - blocked messages show on the dashboard with the reason

## Privacy and security

- **Local only:** the hub listens on `127.0.0.1` only, checks the `Host` and `Origin` headers, and requires a token (`~/.kalhub/token`, readable only by you). The dashboard signs in through the one-time link `kalhub dashboard` prints. The token stays in the URL fragment and is swapped for an HttpOnly cookie.
- **Storage:** history is kept in `~/.kalhub` as JSON Lines. Delete that folder to clear it.
- **Prompt capture:** **Settings → Record prompts and tool details** turns off storing prompt text and tool inputs. With it off, the dashboard only shows that a prompt or tool call happened.

## Configuration

| Variable | Default | |
|---|---|---|
| `KALHUB_PORT` | `8800` | Hub and dashboard port |
| `KALHUB_HOME` | `~/.kalhub` | Data folder |
| `KALHUB_NAME` | auto-name | Name for the session started with it |

## Troubleshooting

| Problem | Fix |
|---|---|
| `/mcp` shows kalhub failed | Run `kalhub init` again (Node.js may have moved), then restart Claude Code. |
| Messages only arrive with my next prompt | Start Claude Code with `--dangerously-load-development-channels server:kalhub`. |
| Dashboard says "Open the dashboard from your terminal" | Open it with `kalhub dashboard`, which signs you in. |
| Port 8800 is taken | Set `KALHUB_PORT` in your shell (and re-run `init` so sessions use it). |
| A session shows "Hooks only" | Its MCP server didn't start. Check `/mcp` in that session. |

## Development

```bash
npm install
npm run verify          # typecheck, build, hub tests, dashboard smoke test
npm run fixtures        # every dashboard state, no hub needed (/dev/fixtures.html)
node scripts/demo.mjs   # a throwaway hub with fake sessions chatting, on port 8899
```

## Licence

MIT © Kalki Solutions
