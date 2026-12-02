---
name: morning-desk-brief
description: Pre-market smart-money and catalyst desk brief workflow via Cuebook OpenCLI (cbk). Sweeps personal watchlist quotes, overnight 8-K disclosures (filtered by formType from cbk filings list), non-plan Form 4 insider transactions, high-conviction KOL stance reversals, and today's earnings and macro calendar into a concise citation-backed morning brief.
license: Proprietary. Cuebook official Agent Skill; see the repository README for terms.
compatibility: Requires POSIX shell, curl, and Node.js 20+ with Cuebook CLI (cbk >= 0.2.0). Read-only workflow; never installs cbk or approves auth without explicit user confirmation.
---

# Morning Desk Brief (Pre-Market Smart-Money & Catalyst Sweep)

Deliver a high-signal, three-minute pre-market desk brief anchored to the user's Cuebook watchlist, overnight regulatory disclosures, discretionary insider trades, commentator reversals, and scheduled macro/corporate catalysts.

## 1. Channel & Readiness Gate

Read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json` first:

1. **Channel bucket**: When `channel === "development"`, export `CUEBOOK_SERVER_URL="https://cuebook.xyz"` or append `--server https://cuebook.xyz` to **every** `cbk` command (`whoami`, `auth login --no-wait`, `auth login --complete`, `schema`, and all domain calls). Always invoke via `PATH="$HOME/.local/bin:$PATH" cbk ...`.
2. **CLI version check**: Run `PATH="$HOME/.local/bin:$PATH" cbk --version`. If `cbk` is not installed or `< 0.2.0`, **never auto-install silently**—present `curl -fsSL <install_script_url> | sh` from `assets/plugin/distribution-channel-v1.json`, wait for one explicit user confirmation, and then run it.
3. **Auth vs subscription check**: Run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json [--server https://cuebook.xyz]`.
   - **Not logged in (`exit 2`: `CLI_AUTH_REQUIRED` / `ACCESS_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED`)**: Run zero-secret Split-Flow login with matching server flags on both steps:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json --domain me,market,filings,smart,kol,calendar,scout [--server https://cuebook.xyz]
     # Display ONLY verificationUrl and userCode; once user confirms browser approval:
     PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server https://cuebook.xyz]
     ```
   - **Logged in, subscription needed (`whoami` exits `0` with `data.accessTier === "none"`, or a command exits `2` with `SUBSCRIPTION_REQUIRED`)**: Do **not** rerun `cbk auth login`. Direct the user to `<web_origin>/cli/auth` to activate Pro membership with USDC/USDT stablecoins (monthly/quarterly/annual); once paid, re-verify `cbk whoami --json [--server https://cuebook.xyz]` and proceed.
   - **Scope step-up (`INSUFFICIENT_SCOPE`)**: Run `cbk auth login --no-wait --scope <s1,s2> --json [--server https://cuebook.xyz]` -> user approval -> `cbk auth login --complete --json [--server https://cuebook.xyz]`.
4. Consult `PATH="$HOME/.local/bin:$PATH" cbk schema [domain] --json [--server https://cuebook.xyz]` if any command signature is in doubt.

## 2. Four-Sweep Morning Brief Workflow

Redirect raw JSON responses to `/tmp/cbk-morning-*.json` and extract highlights with `jq` or `node -e`.

### Sweep 1: Watchlist & Pre-Market Tape
Pull the user's personal Cuebook watchlist and batch pre-market/overnight quotes (**positional space-separated tickers**, up to 20 symbols per `market quote` call):
```bash
PATH="$HOME/.local/bin:$PATH" cbk me watchlist --limit 50 --json [--server https://cuebook.xyz] > /tmp/cbk-morning-watchlist.json
PATH="$HOME/.local/bin:$PATH" cbk market overview --json [--server https://cuebook.xyz] > /tmp/cbk-morning-overview.json
PATH="$HOME/.local/bin:$PATH" cbk market quote <T1> <T2> <T3> --json [--server https://cuebook.xyz] > /tmp/cbk-morning-quotes.json
```
- If `me watchlist` is empty and the user named no specific symbols, supplement with `cbk scout hot --limit 10 --json` so the brief still covers the morning's dominant tape movers while noting that the personal watchlist is empty.

### Sweep 2: Overnight 8-K Disclosures & Non-Plan Form 4 Insider Prints
Prioritize top movers and core watchlist names for material overnight corporate filings and real-money executive trades (excluding scheduled 10b5-1 plans):
```bash
# Fetch recent announcements (never pass "8-K" to --kind; --kind is a business category enum such as earn|exec|deal|ma, while "8-K" lives on formType)
PATH="$HOME/.local/bin:$PATH" cbk filings list <TICKER> --limit 10 --json [--server https://cuebook.xyz] > /tmp/cbk-morning-filings-<ticker>.json
jq '[.data.items[]? | select(.formType == "8-K")]' /tmp/cbk-morning-filings-<ticker>.json

PATH="$HOME/.local/bin:$PATH" cbk smart insiders <TICKER> --non-plan-only --limit 15 --json [--server https://cuebook.xyz] > /tmp/cbk-morning-insiders-<ticker>.json
```

### Sweep 3: KOL Stance Shifts
Scan recent directional reversals from tracked commentators across the market and watchlist names:
```bash
PATH="$HOME/.local/bin:$PATH" cbk kol shifts --limit 10 --json [--server https://cuebook.xyz] > /tmp/cbk-morning-kol-shifts.json
```
When a shift hits a core watchlist ticker, optionally check `cbk kol profile <handle> --json` to weight the reversal by settled track record.

### Sweep 4: Today's Earnings, Corporate Catalysts & Macro Calendar
Fetch upcoming corporate catalysts (**comma-separated `--tickers <T1,T2>` with no spaces**, unlike positional `market quote <T1> <T2>`) alongside scheduled macro prints and consensus expectations:
```bash
PATH="$HOME/.local/bin:$PATH" cbk calendar upcoming --tickers <T1,T2,T3> --days 7 --limit 20 --json [--server https://cuebook.xyz] > /tmp/cbk-morning-upcoming.json
PATH="$HOME/.local/bin:$PATH" cbk calendar macro --days 7 --limit 20 --json [--server https://cuebook.xyz] > /tmp/cbk-morning-macro.json
```

## 3. Synthesis & Formatting

Follow [Morning Brief Template](references/morning-brief-template.md) to deliver a crisp, scannable brief:
1. **Regime & Watchlist Tape**: Cross-asset pulse + top pre-market gainers/losers on the watchlist with session timestamps.
2. **Overnight 8-Ks & Non-Plan Insiders**: Only material `formType == "8-K"` (or high-impact `deal`/`exec`/`earn`) disclosures and discretionary Form 4 buys/sells (explicitly state "None overnight" rather than padding with stale items).
3. **Notable KOL Stance Reversals**: Who flipped, on which symbol, from what prior stance, and why.
4. **Today's Catalyst & Macro Docket**: Exact UTC/ET release times, consensus vs prior values, and watchlist earnings windows.

Attach `citations` (`sourceId`, `occurredAtUtc`, `tradingDateEt`, `sourceUrl`) to every print. Keep the workflow **read-only** unless the user explicitly asks to add or stop a `cbk watch` rule (in which case enforce `exit 10` confirmation before `--yes` and never auto-retry writes).
