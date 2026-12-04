# Scheduling & Delivery

How `portfolio-watch` becomes recurring on each host, and how alerts reach Telegram or WhatsApp. A Skill has no clock of its own: something outside it must start each check.

## Choosing a Cadence

What Cuebook produces sets the useful range:

- The per-asset brief returned by `cbk assets profile` exposes the five newest notes per kind (`progress`, `bullish`, `bearish`) with no "since" filter. Heavily covered names add roughly 10 to 15 progress notes a day, so five notes span a few hours.
- Filings, non-plan insider trades, and macro prints arrive a few times a week per name.

| Cadence | Fits | Note |
| --- | --- | --- |
| Every 4 hours (default) | Most holders | Catches nearly every brief note on busy names |
| Hourly | Active traders, event days | Finest cadence that still returns something new; below this the brief rarely changes |
| Daily | Long-term holders, quiet names | On heavily covered names some notes rotate out between checks (`BRIEF_WINDOW_SATURATED`) |

The helper accepts intervals from `15m` up. One check costs about one call per portfolio plus three to four non-heavy calls per holding, far inside the per-minute read limit shown by `cbk whoami --json` (`data.quotas`).

## The Prompt to Schedule

```text
Run one portfolio-watch check: use the portfolio-watch Skill, poll, alert me only if something new affects my holdings, then acknowledge the tick.
```

## Host Matrix

Use the host's own documentation or `--help` for exact flags; the forms below are the documented ones at the time of writing.

| Host | How to make it recur | Runs when the session or app is closed? | Telegram / WhatsApp |
| --- | --- | --- | --- |
| Claude Code (terminal) | `/loop 4h <prompt>` in the session | No. Session-scoped: fires only while the session is open and idle, and recurring loops expire after some weeks | Not native; use the user's own Telegram bot (below) |
| Claude Code (desktop app) | Ask for a local scheduled task ("check my holdings every 4 hours") or create one under Scheduled | Only while the app is open and the computer is awake; minimum interval one hour | Not native; use the user's own Telegram bot |
| Claude Code cloud scheduled tasks | Not suitable: a cloud run has neither the local `cbk` login nor the local ledger | n/a | n/a |
| Codex (ChatGPT desktop app) | Ask for a scheduled task in the app | Local projects need the computer on and the app running | Not native; use the user's own Telegram bot |
| Codex CLI | No built-in scheduler; run `codex exec "<prompt>"` from the operating system's scheduler | Yes, if the OS scheduler runs it | Not native; use the user's own Telegram bot |
| OpenClaw | `openclaw automations create "0 */4 * * *" "<prompt>" --name "Portfolio watch" --session isolated --announce --channel telegram --to "<chat id>"` | Yes, while the Gateway runs | Native: Telegram and WhatsApp channels; set delivery to `host` |
| Hermes Agent | `/cron add "every 4h" "<prompt>"` from the chat that should receive alerts, or `hermes cron create "every 4h" "<prompt>"` | Yes, while the gateway runs | Native: Telegram and WhatsApp gateways; cron output returns to the originating chat; set delivery to `host` |
| Cursor and other Agent Skills hosts | Use the host's scheduler if it has one; otherwise its non-interactive mode from the OS scheduler | Depends on the host | Not native; use the user's own Telegram bot |
| Any host without a scheduler | On-demand only: the user asks, one check runs | n/a | Chat |

Operating-system scheduler pattern (cron, launchd, systemd timers) for hosts with a non-interactive mode, set up by the user:

```text
0 */4 * * *  cd "$HOME" && <host non-interactive command> "<prompt>"
```

Tell the user the truth about durability for their host in one sentence before finishing setup. Do not describe a session-scoped loop as "always on".

## Telegram With the User's Own Bot

For hosts without a native messaging channel. The user creates and owns the bot; the Skill never sees the token in conversation.

1. **Create the bot (user, in Telegram)**: open a chat with `@BotFather`, send `/newbot`, choose a name, and keep the token it returns private.
2. **Open the conversation (user)**: open the new bot and press Start, then send it any message. A bot cannot message a person who has not started it.
3. **Find the chat id (user, in their own terminal)**: with the token exported in that terminal only,
   ```bash
   curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/getUpdates"
   ```
   and read `result[0].message.chat.id`.
4. **Store both values privately (user)**: create `~/.cuebook-portfolio-watch/notify.env` with two lines, `TELEGRAM_BOT_TOKEN=...` and `TELEGRAM_CHAT_ID=...`, then `chmod 600` the file. Exporting both variables in the environment that runs the checks works too.
5. **Connection test (agent, after the user says it is done)**: send one test message and ask the user to confirm it arrived:
   ```bash
   printf 'Portfolio watch is connected. Alerts for your holdings will arrive here.' | node <skill_dir>/scripts/portfolio_watch.mjs notify --channel telegram
   ```
6. **Switch delivery**: `node <skill_dir>/scripts/portfolio_watch.mjs init --channel telegram`.

Guardrails:

- If the user pastes a token into the conversation, do not use or repeat it; ask them to revoke it with `@BotFather` (`/revoke`) and store the new one in `notify.env` themselves.
- The helper only calls `sendMessage` to the configured chat id. It refuses a `notify.env` that other accounts can read.
- If sending fails, deliver that alert in chat and say Telegram needs attention. Do not retry in a loop.

## WhatsApp

WhatsApp has no personal bot API comparable to Telegram's, so the helper does not send to WhatsApp directly.

- **Host with a native WhatsApp channel (OpenClaw, Hermes)**: schedule the check on that host and set delivery to `host`; the host's own WhatsApp link carries the alert. Connecting that link is the host's setup flow, done by the user.
- **Any other host**: the official route is the WhatsApp Business Cloud API, which requires a Meta business app and pre-approved message templates for messages the business initiates. That is a heavier setup than a holdings alert warrants; offer Telegram or chat instead, and say why.

Until a channel is confirmed working, alerts go to chat.
