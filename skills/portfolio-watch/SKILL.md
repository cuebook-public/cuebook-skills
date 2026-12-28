---
name: portfolio-watch
description: Holdings companion workflow via Cuebook OpenCLI (cbk). The user states the stocks and crypto they hold (quantity and cost optional), picks a check frequency and a delivery channel (this chat, their own Telegram bot, or a host-native Telegram/WhatsApp channel). The Skill first explains where each position stands from filings, financials, price structure, ownership, insider activity, positioning, and event coverage, agrees on what to watch, then checks Cuebook on that cadence and alerts only when something new touches a position or one of those watchpoints, never repeating an item.
license: MIT. See LICENSE in the repository root.
compatibility: Requires POSIX shell, curl, and Node.js 20+ with Cuebook CLI (cbk >= 0.3.0). Read-only against Cuebook; keeps holdings, a compact state card per holding, and a seen-item ledger in a local file. Recurring checks need a host scheduler (falls back to on-demand checks). Never installs cbk, approves auth, or handles messaging tokens without explicit user action.
---

# Portfolio Watch (Holdings Companion)

Keep watch over the positions a user actually holds. Start by telling them where each position stands and what would change that picture. Then, on every check, read what is new in Cuebook, compare it with that picture, and either send a short alert that says what happened and which of their judgments it touches, or stay quiet.

The pain this solves: an investor cannot read everything about everything they own, and generic news feeds do not know what they hold. The value is the filter, so silence on a quiet day is a correct result.

## 1. Channel & Readiness Gate

Read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json` first:

1. **Channel bucket**: When `channel === "development"`, export `CUEBOOK_SERVER_URL="<web_origin>"` or append `--server <web_origin>` to **every** `cbk` command, and pass `--server <web_origin>` to the helper's `init`. Always invoke via `PATH="$HOME/.local/bin:$PATH" cbk ...`.
2. **CLI version check**: Run `PATH="$HOME/.local/bin:$PATH" cbk --version`. If `cbk` is not installed or `< 0.3.0`, **never auto-install silently**: present `curl -fsSL <install_script_url> | sh` from `assets/plugin/distribution-channel-v1.json`, wait for one explicit user confirmation, and then run it.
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

Collect three things, plus one optional. Ask only for what the user has not already said.

1. **Holdings**: tickers for stocks, ETFs, and crypto. Quantity and average cost are optional; with them, alerts can state position size, today's dollar impact, and distance from cost. Accept free text ("40 NVDA at 118, some TSLA, 0.35 BTC") and normalize it to `SYMBOL[:QTY][@COST]`.
2. **Frequency**: how often to check. Offer `every 4 hours` as the default, `hourly` for an active trader, `daily` for a long-term holder. See the cadence notes in [Scheduling & Delivery](references/scheduling-and-delivery.md).
3. **Delivery**: `chat` (answer in this conversation), `telegram` (the user's own bot), or `host` (the host already talks to the user over Telegram or WhatsApp). If the user wants Telegram or WhatsApp, follow the guide in [Scheduling & Delivery](references/scheduling-and-delivery.md); until it is connected, deliver in chat.
4. **Why they hold it (optional, ask once)**: one sentence per holding if they want to give it ("AI capex keeps growing", "long-term store of value"). It sharpens what counts as relevant. If they skip it, carry on.

Register the watch with the bundled helper (`<skill_dir>` is the directory that contains this `SKILL.md`):

```bash
node <skill_dir>/scripts/portfolio_watch.mjs init --holdings "NVDA:40@118,TSLA:15,BTC:0.35@61000" --interval 4h --channel chat [--language <user language tag>] [--server <web_origin>]
```

- `init` resolves every symbol through `cbk market quote`. On `UNRESOLVED_SYMBOL`, find the exact symbol with `cbk assets search "<name>" --json` and confirm with the user before retrying; never guess between similarly named assets.
- Re-running `init` with new flags changes holdings, frequency, or delivery and keeps the ledger and state cards. To add or drop a holding without restating the rest, use `init --add "XAUUSD,ETH:2"` or `init --remove "TSLA"`; a symbol given without quantity or cost keeps the stored values. `status` shows the current setup; `reset` clears the ledger; `reset --all` removes everything.
- Quantities, cost, and the user's reasons stay in `~/.cuebook-portfolio-watch/state.json` on the user's machine. Only ticker symbols are sent to Cuebook.

Then run the cold start (section 3) and arrange the recurring schedule (section 4).

## 3. Cold Start: Explain Where Things Stand, Agree on What to Watch

The first run does two jobs: it gives the user a clear picture of each position today, and it fixes what later checks compare against.

1. **Build the picture**:
   ```bash
   node <skill_dir>/scripts/portfolio_watch.mjs baseline > /tmp/cbk-portfolio-watch-baseline.json
   node <skill_dir>/scripts/portfolio_watch.mjs poll > /tmp/cbk-portfolio-watch-tick.json
   ```
   `baseline` returns a compact dossier per holding (a few kilobytes each, already reduced from much larger responses): `business` (`cbk assets profile`), `financials` and next earnings date (`cbk assets financials`), `priceStructure` with trend, averages, support and resistance, and the one-year range (`cbk market technicals`), `flow` (`cbk market flow`), `commentatorPositioning` as bullish/bearish counts (`cbk kol stances`), `ownership` (`cbk smart holders`), `insiderActivity` (`cbk smart insiders --non-plan-only`), `recentFilings` (`cbk filings list`), `valueChain` (`cbk assets chain`), and the user's `position`. `portfolio` adds shared themes, holdings linked through the value chain, and macro and corporate dates ahead (`cbk calendar macro`, `cbk calendar upcoming`). The first `poll` adds what happened in the last 24 hours.
   - **Baseline health supplements by asset class**:
     - For **`crypto` holdings** (crypto-only; never run on equity tickers to avoid `UNSUPPORTED_ASSET_CLASS`), inspect `cbk market derivatives <TICKER> --json` (cross-venue perpetual OI/funding leverage crowding, smart-vs-retail L/S divergence, and forced liquidation risk), `cbk assets onchain <TICKER> --json` (DefiLlama protocol/chain TVL, real token-holder revenue `holdersRevenue24hUsd`, and on-chain stablecoin supply / `1d/7d` net mint flows), and `cbk smart onchain <TICKER> --json` (Top 10 CEX clean-reserve net inflow sell-pressure warning vs net outflow accumulation, Hyperliquid Top 100 whale net exposure, and nearby `[-15%, +15%]` `liquidationClusters15Pct` liquidation bands).
     - For **US `equity` and `etf` holdings** with options catalysts or dealer pinning, inspect `cbk market options <TICKER> --json` on demand (GEX/DEX gamma walls, call/put OI positioning, `earningsMoves`/`eventMoves`, and unusual whale prints).
2. **Tell the user where each position stands**, following "Cold-Start Briefing" in the [Alert Playbook](references/alert-playbook.md): one short block per holding built from several different sources, then the portfolio-level view (concentration, shared exposure, dates ahead).
3. **Propose three to five watchpoints per holding**: concrete, checkable conditions that would change the picture, taken from the dossier (a support level, the next earnings date, a pending filing, a positioning extreme, an insider pattern, a dependency on another holding). Fold in the user's reason for holding when they gave one. Let the user edit them; do not block on a reply during unattended setup.
4. **Save one compact state card per holding** (write the JSON file yourself, then store it):
   ```bash
   node <skill_dir>/scripts/portfolio_watch.mjs remember --file /tmp/cbk-portfolio-watch-cards.json
   ```
   ```json
   {
     "NVDA": {
       "state": "Where it stands in three or four sentences: trend and key levels, last quarter, what the market is focused on.",
       "watchpoints": ["Closes below the 140-144 support zone", "Q4 report on Feb 25: data-center revenue vs. guidance", "Another non-plan insider sale above $10M"],
       "thesis": "The user's own reason for holding, if given",
       "keyDates": [{ "date": "2027-02-25", "what": "Q4 earnings" }],
       "related": ["TSM", "CRWV"]
     }
   }
   ```
   The card is what later checks are judged against, so write it for a reader who has seen nothing else. Limits: `state` 700 characters, six watchpoints, six key dates.
5. **Acknowledge** the first tick (section 5, step 6).

## 4. Making It Recur

A Skill cannot wake itself. Recurrence comes from the host's scheduler, and what is available differs per host. Follow the host table in [Scheduling & Delivery](references/scheduling-and-delivery.md) and schedule this standard prompt at the chosen cadence:

```text
Run one portfolio-watch check: use the portfolio-watch Skill, poll, alert me only if something new affects my holdings or watchpoints, then acknowledge the tick.
```

Tell the user once, plainly and without fuss, what keeps the checks running on their host (for example "these checks run while this app stays open; when it is closed they pause and pick up from where they left off"). If the user needs checks to continue while their computer is off, the only route is to run them on a host that stays on (for example OpenClaw or Hermes on an always-on machine, which can also deliver to Telegram or WhatsApp).

If the host has no scheduler, fall back to on-demand: whenever the user asks "anything new on my holdings?", run one check. The ledger still guarantees they only hear what is new since the last time.

## 5. One Check (Poll -> Judge -> Alert -> Acknowledge)

1. **Poll**:
   ```bash
   node <skill_dir>/scripts/portfolio_watch.mjs poll > /tmp/cbk-portfolio-watch-tick.json
   ```
   Exit `2` means the readiness gate in section 1 failed. The helper reads `cbk market quote`, `cbk market flow`, `cbk kol stances` (counts only), `cbk filings list`, `cbk smart insiders --non-plan-only`, `cbk assets profile`, `cbk calendar macro`, `cbk calendar upcoming`, `cbk scout hot`, and a budgeted number of `cbk scout cues` calls for event coverage.
   - **Cadence check enrichment for active movers & watchpoints**: On each cadence check when a `crypto` holding moves, approaches a watchpoint, or shows elevated `market flow` leverage/liquidation signals, cross-check `cbk market derivatives <TICKER> --json` (leverage crowding & `1h/4h/24h` forced liquidation risk), `cbk assets onchain <TICKER> --json` (protocol TVL / `holdersRevenue24hUsd` shifts and stablecoin net mints), and `cbk smart onchain <TICKER> --json` (Top 10 CEX net deposit sell-pressure alerts vs net withdrawal lockups, Hyperliquid whale exposure flips, and nearby `liquidationClusters15Pct` bands). For US `equity` and `etf` holdings experiencing sharp price/flow moves or options-wall watchpoints, optionally check `cbk market options <TICKER> --json` for GEX/OI wall shifts and unusual whale activity.
2. **Read the report**. Each entry in `holdings[]` carries the position snapshot, the stored `baseline` card (state, watchpoints, thesis, key dates), `alreadyTold` (one line per earlier alert), and unseen `items[]`. Every item has a `tier` and may be `urgent`:
   - `market`: `price_move`, `level_cross` (a stored level was crossed), `flow_shift`, `sentiment_shift`
   - `official`: `filing`, `insider_trade`, `macro_reported`, `macro_upcoming`, `corporate_event_upcoming`
   - `media`: `event_card` (synthesized coverage of interviews, hearings, broadcasts, articles)
   - `digest`: `brief_progress`, `brief_bullish`, `brief_bearish` (Cuebook's rolling summary, built largely from social posts), `narrative_event`

   `sourceMix` counts items per tier; `coverage[]` and `errors[]` say where this check could not see.
3. **Judge** every item against the holding's card using the [Alert Playbook](references/alert-playbook.md): does it hit a watchpoint, change the stated picture, or bear on the user's reason for holding? `urgent` items always go out. Lead with `market` and `official` items, use `media` for what happened, and treat `digest` items as supporting context. Merge items that describe the same event.
4. **Alert or stay quiet**, in the user's language, through the configured channel (section 6). Do not include source links, post URLs, or account handles; name the kind of source in plain words when it helps ("in an 8-K filed today", "in a CNBC interview").
5. **Keep the memory compact**. When a holding's `rebaseDue` is non-empty (`NO_BASELINE`, `BASELINE_STALE`, `TOLD_LOG_FULL`, `NEW_FINANCIALS`), refresh it after alerting: `baseline --symbol <SYMBOL>`, rewrite its card so the `state` absorbs what `alreadyTold` and this check added, drop watchpoints that have resolved, add new ones, and `remember` it. Saving a card clears that holding's told log. Tell the user in one line when a watchpoint changed.
6. **Acknowledge** only after the alert was delivered (or after deciding nothing qualified). When something was sent, record one line per holding about what the user was told:
   ```bash
   node <skill_dir>/scripts/portfolio_watch.mjs ack --tick <tickId> [--told-file /tmp/cbk-portfolio-watch-told.json]
   ```
   ```json
   { "TSLA": "Dec 4: 8-K on the CFO transition; stock -3% and holding above the 200-day average." }
   ```
   Acknowledging records every item of this tick as seen, including the ones judged not worth an alert, so none of them returns. If delivery failed, do not acknowledge; the next check will offer the same items again.

## 6. Delivery

- **chat**: write the alert as the reply. On a scheduled check with nothing to report, reply with one short line at most (for example "Checked 14:00, nothing new on your holdings") or nothing if the host allows an empty turn.
- **telegram**: write the alert text to a temporary file and send it with the helper, which reads the bot token and chat id only from the user's environment or their private `notify.env`:
  ```bash
  node <skill_dir>/scripts/portfolio_watch.mjs notify --channel telegram --text-file /tmp/cbk-portfolio-watch-alert.txt
  ```
  Exit `3` (`TELEGRAM_NOT_CONFIGURED`, `TELEGRAM_SEND_FAILED`) means fall back to chat for this alert and tell the user once. When nothing qualifies, send nothing.
- **host**: the host's own channel (for example an OpenClaw or Hermes Telegram/WhatsApp gateway) delivers the reply; just write the alert. When nothing qualifies, follow the host's convention for a silent run.

Never ask the user to paste a bot token or any secret into the conversation, never echo one, and never use the user's bot for anything other than the connection test and their own alerts.

## 7. Boundaries

- Strictly **read-only** against Cuebook. The only writes are the local state, card, and ledger files.
- Describe what happened and how it relates to the position and the watchpoints. Do not tell the user to buy, sell, trim, add, or hold, and do not pad alerts with boilerplate caveats.
- Ground every claim in the dossier, the poll report, or a `cbk` response. If Cuebook shows a price move but no driver, say that no driver is visible yet.
- One person's post is not a development. Commentator opinion enters only as an aggregate (`commentatorPositioning`, `sentiment_shift`) or when an `official` or `media` item confirms the fact behind it.
- Event coverage uses `cbk scout cues`, which draws on the account's heavy daily quota. The helper reads event cards only for holdings where something moved in this check (a price move or level cross, a new filing or insider trade, a new brief progress note) plus one routine read per holding per day, most urgent first, at most `--heavy-per-tick` per check (default 5) and `--heavy-daily-budget` per day (default 60); a quiet check spends none. raise them with `init` only when `cbk whoami --json` shows a larger `heavyDailyLimit`. Never call `cbk pack`, `cbk scout web`, or `cbk scout odds` from a recurring check.
- Report gaps once and plainly: see "Coverage Notes" in the [Alert Playbook](references/alert-playbook.md).
- For one-off research on a ticker route to `query-cuebook`; for a pre-market sweep of the Cuebook watchlist route to `morning-desk-brief`.
