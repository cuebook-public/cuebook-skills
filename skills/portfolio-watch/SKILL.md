---
name: portfolio-watch
description: Holdings companion workflow via Cuebook OpenCLI (cbk). The user states the stocks and crypto they hold (quantity and cost optional), picks a check frequency and a delivery channel (this chat, their own Telegram bot, or a host-native Telegram/WhatsApp channel), and the Skill then sweeps Cuebook asset briefs, filings, non-plan insider trades, KOL stance reversals, macro prints, and price moves on that cadence, alerting only when something new touches a position and never repeating an item.
license: MIT. See LICENSE in the repository root.
compatibility: Requires POSIX shell, curl, and Node.js 20+ with Cuebook CLI (cbk >= 0.2.0). Read-only against Cuebook; keeps holdings and a seen-item ledger in a local file. Recurring checks need a host scheduler (falls back to on-demand checks). Never installs cbk, approves auth, or handles messaging tokens without explicit user action.
---

# Portfolio Watch (Holdings Companion)

Keep watch over the positions a user actually holds. On every check, read what is new in Cuebook for each holding, decide whether it changes anything for that position, and either send a short alert that says what happened and why it matters to this position, or stay quiet.

The pain this solves: an investor cannot read everything about everything they own, and generic news feeds do not know what they hold. The value is the filter, so silence on a quiet day is a correct result.

## 1. Channel & Readiness Gate

Read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json` first:

1. **Channel bucket**: When `channel === "development"`, export `CUEBOOK_SERVER_URL="<web_origin>"` or append `--server <web_origin>` to **every** `cbk` command, and pass `--server <web_origin>` to the helper's `init`. Always invoke via `PATH="$HOME/.local/bin:$PATH" cbk ...`.
2. **CLI version check**: Run `PATH="$HOME/.local/bin:$PATH" cbk --version`. If `cbk` is not installed or `< 0.2.0`, **never auto-install silently**: present `curl -fsSL <install_script_url> | sh` from `assets/plugin/distribution-channel-v1.json`, wait for one explicit user confirmation, and then run it.
3. **Auth vs subscription check**: Run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json [--server <web_origin>]`.
   - **Not logged in (`exit 2`: `CLI_AUTH_REQUIRED` / `ACCESS_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED`)**: Run zero-secret Split-Flow login with matching server flags on both steps:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json --domain market,assets,filings,smart,kol,calendar,scout [--server <web_origin>]
     # Display ONLY verificationUrl and userCode; once the user confirms browser approval:
     PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server <web_origin>]
     ```
   - **Logged in, subscription needed (`whoami` exits `0` with `data.accessTier === "none"`, or a command exits `2` with `SUBSCRIPTION_REQUIRED`)**: Do **not** rerun `cbk auth login`. Direct the user to `<web_origin>/cli/auth` to activate Pro membership, then re-verify `cbk whoami --json [--server <web_origin>]`.
   - **Scope step-up (`INSUFFICIENT_SCOPE`)**: Run `cbk auth login --no-wait --scope <s1,s2> --json [--server <web_origin>]` -> user approval -> `cbk auth login --complete --json [--server <web_origin>]`.
4. During an unattended scheduled check, a readiness failure is itself the message: tell the user in one line that the watch is paused and what they need to do (log in again, renew). Never loop on login prompts.

## 2. Setup Conversation

Collect exactly three things. Ask only for what the user has not already said.

1. **Holdings**: tickers for stocks, ETFs, and crypto. Quantity and average cost are optional; with them, alerts can state position size, today's dollar impact, and distance from cost. Accept free text ("40 NVDA at 118, some TSLA, 0.35 BTC") and normalize it to `SYMBOL[:QTY][@COST]`.
2. **Frequency**: how often to check. Offer `every 4 hours` as the default, `hourly` for an active trader, `daily` for a long-term holder. See the cadence notes in [Scheduling & Delivery](references/scheduling-and-delivery.md) before promising anything faster than hourly.
3. **Delivery**: `chat` (answer in this conversation), `telegram` (the user's own bot), or `host` (the host already talks to the user over Telegram or WhatsApp). If the user wants Telegram or WhatsApp, follow the guide in [Scheduling & Delivery](references/scheduling-and-delivery.md); until it is connected, deliver in chat.

Then register the watch with the bundled helper (`<skill_dir>` is the directory that contains this `SKILL.md`):

```bash
node <skill_dir>/scripts/portfolio_watch.mjs init --holdings "NVDA:40@118,TSLA:15,BTC:0.35@61000" --interval 4h --channel chat [--language <user language tag>] [--server <web_origin>]
```

- `init` resolves every symbol through `cbk market quote`. On `UNRESOLVED_SYMBOL`, find the exact symbol with `cbk assets search "<name>" --json` and confirm with the user before retrying; never guess between similarly named assets.
- Re-running `init` with new flags changes holdings, frequency, or delivery and keeps the seen ledger. `status` shows the current setup; `reset` clears the ledger; `reset --all` removes everything.
- Quantities and cost stay in `~/.cuebook-portfolio-watch/state.json` on the user's machine. Only ticker symbols are sent to Cuebook.

Finish setup by running one check immediately (section 4) so the user sees a baseline of the last 24 hours, then arrange the recurring schedule (section 3).

## 3. Making It Recur

A Skill cannot wake itself. Recurrence comes from the host's scheduler, and what is available differs per host. Follow the host table in [Scheduling & Delivery](references/scheduling-and-delivery.md), schedule this standard prompt at the chosen cadence, and tell the user plainly what keeps it alive (for example "this only runs while this session stays open"):

```text
Run one portfolio-watch check: use the portfolio-watch Skill, poll, alert me only if something new affects my holdings, then acknowledge the tick.
```

If the host has no scheduler, say so and fall back to on-demand: whenever the user asks "anything new on my holdings?", run one check. The ledger still guarantees they only hear what is new since the last time.

## 4. One Check (Poll -> Judge -> Alert -> Acknowledge)

1. **Poll**:
   ```bash
   node <skill_dir>/scripts/portfolio_watch.mjs poll > /tmp/cbk-portfolio-watch-tick.json
   ```
   Exit `2` means the readiness gate in section 1 failed. The helper calls only non-heavy read methods: `cbk market quote`, `cbk assets profile` (asset brief), `cbk filings list`, `cbk smart insiders --non-plan-only`, `cbk kol shifts`, `cbk calendar macro`, `cbk calendar upcoming`, and `cbk scout hot`.
2. **Read the report**: `holdings[]` carries the position snapshot (`price`, `dayChangePct`, `sinceLastCheckPct`, `positionValue`, `dayPnl`, `unrealizedPnlPct`, `weightPct`), unseen `items[]`, and a `kolReversals` tally. `portfolio.items[]` carries macro prints and narrative events linked to held assets. `coverage[]` and `errors[]` say where this check could not see.
3. **Judge** every candidate against the [Alert Playbook](references/alert-playbook.md). Most candidates are not alerts. Merge candidates that describe the same event into one alert.
4. **Source link (optional, budgeted)**: asset brief notes carry no URL. To attach one, spend at most three heavy calls per check: `cbk scout cues --sym <SYMBOL> --q "<two or three keywords>" --limit 5 --json [--server <web_origin>]` and use the matching card's `sourceUrl` from `citations`. Heavy methods share a small daily quota, so never put them in the per-holding sweep.
5. **Alert or stay quiet**, in the user's language, through the configured channel (section 5). On the first check, present the result as a baseline: where each position stands and the few things from the last 24 hours worth knowing.
6. **Acknowledge** only after the alert was delivered (or after deciding nothing qualified):
   ```bash
   node <skill_dir>/scripts/portfolio_watch.mjs ack --tick <tickId>
   ```
   Acknowledging records every candidate of this tick as seen, including the ones judged not worth an alert, so none of them returns. If delivery failed, do not acknowledge; the next check will offer the same items again.

## 5. Delivery

- **chat**: write the alert as the reply. On a scheduled check with nothing to report, reply with one short line at most (for example "Checked 14:00, nothing new on your holdings") or nothing if the host allows an empty turn.
- **telegram**: write the alert text to a temporary file and send it with the helper, which reads the bot token and chat id only from the user's environment or their private `notify.env`:
  ```bash
  node <skill_dir>/scripts/portfolio_watch.mjs notify --channel telegram --text-file /tmp/cbk-portfolio-watch-alert.txt
  ```
  Exit `3` (`TELEGRAM_NOT_CONFIGURED`, `TELEGRAM_SEND_FAILED`) means fall back to chat for this alert and tell the user once. When nothing qualifies, send nothing.
- **host**: the host's own channel (for example an OpenClaw or Hermes Telegram/WhatsApp gateway) delivers the reply; just write the alert. When nothing qualifies, follow the host's convention for a silent run.

Never ask the user to paste a bot token or any secret into the conversation, never echo one, and never use the user's bot for anything other than the connection test and their own alerts.

## 6. Boundaries

- Strictly **read-only** against Cuebook. The only writes are the local state and ledger files.
- Describe what happened and how it relates to the position. Do not tell the user to buy, sell, trim, add, or hold, and do not pad alerts with boilerplate caveats.
- Ground every claim in the poll report or a `cbk` response: `citations` (`sourceId`, `occurredAtUtc`, `sourceUrl`) and `meta.asOf`. If Cuebook shows a price move but no driver, say that no driver is visible yet rather than inventing one.
- Report gaps honestly: holdings with `NO_ASSET_BRIEF` are covered by filings, insiders, reversals, and price only; `BRIEF_WINDOW_SATURATED` means items may have rotated out between checks and a shorter interval would help.
- For one-off research on a ticker route to `query-cuebook`; for a pre-market sweep of the Cuebook watchlist route to `morning-desk-brief`.
