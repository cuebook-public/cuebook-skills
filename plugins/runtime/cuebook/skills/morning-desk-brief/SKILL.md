---
name: morning-desk-brief
description: Pre-market smart-money, supply-unlock, and catalyst desk brief workflow via Cuebook OpenCLI (cbk). Sweeps personal watchlist quotes, cross-asset & crypto CEX dry-powder/Hyperliquid whale flows (cbk smart onchain), overnight crypto liquidations & on-chain TVL/stablecoin mints (cbk market derivatives, cbk assets onchain), overnight 8-K disclosures (filtered by formType from cbk filings list), non-plan Form 4 & Form 144 insider disclosures, high-conviction KOL stance reversals, upcoming IPO lockup and Crypto cliff token unlocks (cbk calendar upcoming + cbk assets lockup), and today's earnings, Fed nowcast, and macro calendar into a concise citation-backed morning brief.
license: MIT. See LICENSE in the repository root.
compatibility: Requires POSIX shell, curl, and Node.js 20+ with Cuebook CLI (cbk >= 0.3.0). Read-only workflow; never installs cbk or approves auth without explicit user confirmation.
---

# Morning Desk Brief (Pre-Market Smart-Money, Supply-Unlock & Catalyst Sweep)

Deliver a high-signal, three-minute pre-market desk brief anchored to the user's Cuebook watchlist, cross-asset and crypto smart-money/derivatives positioning, overnight regulatory disclosures, discretionary insider trades, commentator reversals, imminent IPO/token supply unlocks, and scheduled macro/corporate catalysts.

## 1. Channel & Readiness Gate

Read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json` first:

1. **Channel bucket**: When `channel === "development"`, export `CUEBOOK_SERVER_URL="<web_origin>"` or append `--server <web_origin>` to **every** `cbk` command (`whoami`, `auth login --no-wait`, `auth login --complete`, `schema`, and all domain calls). Always invoke via `PATH="$HOME/.local/bin:$PATH" cbk ...`.
2. **CLI version check**: Run `PATH="$HOME/.local/bin:$PATH" cbk --version`. If `cbk` is not installed or `< 0.3.0`, **never auto-install silently**—present `curl -fsSL <install_script_url> | sh` from `assets/plugin/distribution-channel-v1.json`, wait for one explicit user confirmation, and then run it.
3. **Auth vs subscription check**: Run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json [--server <web_origin>]`.
   - **Not logged in (`exit 2`: `CLI_AUTH_REQUIRED` / `ACCESS_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED`)**: Run zero-secret Split-Flow login with matching server flags on both steps:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json --domain me,market,assets,filings,smart,kol,calendar,scout [--server <web_origin>]
     # Display ONLY verificationUrl and userCode; once user confirms browser approval:
     PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server <web_origin>]
     ```
   - **Logged in, subscription needed (`whoami` exits `0` with `data.accessTier === "none"`, or a command exits `2` with `SUBSCRIPTION_REQUIRED`)**: Do **not** rerun `cbk auth login`. Direct the user to `<web_origin>/cli/auth` to activate Pro membership with USDC/USDT stablecoins (monthly/quarterly/annual); once paid, re-verify `cbk whoami --json [--server <web_origin>]` and proceed.
   - **Scope step-up (`INSUFFICIENT_SCOPE`)**: Run `cbk auth login --no-wait --scope <s1,s2> --json [--server <web_origin>]` -> user approval -> `cbk auth login --complete --json [--server <web_origin>]`.
4. Consult `PATH="$HOME/.local/bin:$PATH" cbk schema [domain] --json [--server <web_origin>]` if any command signature is in doubt.

## 2. Four-Sweep Morning Brief Workflow

Redirect raw JSON responses to `/tmp/cbk-morning-*.json` and extract highlights with `jq` or `node -e`.

### Sweep 1: Watchlist, Pre-Market Tape & Cross-Asset / Crypto Pulse
Pull the user's personal Cuebook watchlist, batch pre-market/overnight quotes (**positional space-separated tickers**, up to 20 symbols per `market quote` call), and market-wide plus core-watchlist crypto on-chain/derivatives pulse:
```bash
PATH="$HOME/.local/bin:$PATH" cbk me watchlist --limit 50 --json [--server <web_origin>] > /tmp/cbk-morning-watchlist.json
PATH="$HOME/.local/bin:$PATH" cbk market overview --json [--server <web_origin>] > /tmp/cbk-morning-overview.json
PATH="$HOME/.local/bin:$PATH" cbk market quote <T1> <T2> <T3> --json [--server <web_origin>] > /tmp/cbk-morning-quotes.json

# Market-wide crypto smart money: Top 10 CEX clean-reserve flows (stablecoinDryPowderNetflow24hUsd, btcNetflow24hUsd; pass BTC for coin-denominated netflow24hCoins) + Hyperliquid Top 100 whale aggregate net exposure (totalNetExposureUsd, globalWhaleLongShortRatio)
PATH="$HOME/.local/bin:$PATH" cbk smart onchain --json [--server <web_origin>] > /tmp/cbk-morning-smart-onchain.json

# Core Crypto watchlist names only (skip on equity tickers to avoid UNSUPPORTED_ASSET_CLASS):
# Overnight 24h forced liquidation flushes (liq24hTotalUsd, liq24hLongDominancePct) & top-trader vs retail L/S ratios (binanceTopTraderPositionLsRatio, binanceSmartVsRetailDivergence)
PATH="$HOME/.local/bin:$PATH" cbk market derivatives <CRYPTO_TICKER> --json [--server <web_origin>] > /tmp/cbk-morning-deriv-<ticker>.json
# 1d/7d stablecoin net mints and DefiLlama protocol/chain TVL shifts
PATH="$HOME/.local/bin:$PATH" cbk assets onchain <CRYPTO_TICKER> --json [--server <web_origin>] > /tmp/cbk-morning-onchain-<ticker>.json
```
- If `me watchlist` is empty and the user named no specific symbols, supplement with `cbk scout hot --limit 10 --json` so the brief still covers the morning's dominant tape movers while noting that the personal watchlist is empty.

### Sweep 2: Overnight 8-K Disclosures & Non-Plan Form 4 Insider Prints
Prioritize top movers and core watchlist names for material overnight corporate filings and real-money executive trades (excluding scheduled 10b5-1 plans):
```bash
# Fetch recent announcements (never pass "8-K" to --kind; --kind is a business category enum such as earn|exec|deal|ma, while "8-K" lives on formType)
PATH="$HOME/.local/bin:$PATH" cbk filings list <TICKER> --limit 10 --json [--server <web_origin>] > /tmp/cbk-morning-filings-<ticker>.json
jq '[.data.items[]? | select(.formType == "8-K")]' /tmp/cbk-morning-filings-<ticker>.json

PATH="$HOME/.local/bin:$PATH" cbk smart insiders <TICKER> --non-plan-only --limit 15 --json [--server <web_origin>] > /tmp/cbk-morning-insiders-<ticker>.json
```

### Sweep 3: KOL Stance Shifts
Scan recent directional reversals from tracked commentators across the market and watchlist names:
```bash
PATH="$HOME/.local/bin:$PATH" cbk kol shifts --limit 10 --json [--server <web_origin>] > /tmp/cbk-morning-kol-shifts.json
```
When a shift hits a core watchlist ticker, optionally check `cbk kol profile <handle> --json` to weight the reversal by settled track record.

### Sweep 4: Today's Earnings, Supply Unlocks, Corporate Catalysts & Macro Calendar
Fetch upcoming corporate catalysts and supply unlock hazards (**comma-separated `--tickers` and `--types` with no spaces**, unlike positional `market quote <T1> <T2>`) alongside scheduled macro prints and consensus expectations:
```bash
PATH="$HOME/.local/bin:$PATH" cbk calendar upcoming --tickers <T1,T2,T3> --types earnings,stock_split,ipo_listing,ipo_lockup,token_unlock --days 7 --limit 20 --json [--server <web_origin>] > /tmp/cbk-morning-upcoming.json
PATH="$HOME/.local/bin:$PATH" cbk calendar macro --days 7 --limit 20 --json [--server <web_origin>] > /tmp/cbk-morning-macro.json
```
- **Distinguish unlock dual dates**: Always separate the literal / post-close expiry date (`nominalUnlockDateEt`, e.g. when `unlockTiming == "after_market_close"`) from the first full actionable trading session (`effectiveTradeDateEt`, which `calendar upcoming` sorts by).
- **Drill into imminent unlock names**: For any watchlist symbol or pre-market mover hitting an upcoming 7-day `ipo_lockup` or Crypto `cliff` `token_unlock` window, run:
  ```bash
  PATH="$HOME/.local/bin:$PATH" cbk assets lockup <TICKER> --json [--server <web_origin>] > /tmp/cbk-morning-lockup-<ticker>.json
  ```
  Verify split-adjusted tranche size (`effectiveMaxUnits`, `pctOfCirculatingOrFloat`), rolled-over shares from unreached earlier tiers (`rolledInUnits`), and fresh `revisionEvents` such as overnight SEC `Form 144` notices (`rule144_notice`) or `8-K` early underwriter waivers (`underwriter_waiver`).

## 3. Synthesis & Formatting

Follow [Morning Brief Template](references/morning-brief-template.md) to deliver a crisp, scannable brief:
1. **Regime & Watchlist Tape**: Cross-asset pulse + top pre-market gainers/losers on the watchlist with session timestamps, plus Crypto Top 10 CEX stablecoin dry powder / BTC reserve netflows and Hyperliquid Top 100 whale posture (`cbk smart onchain`), overnight `24h` forced liquidation flushes & top-trader L/S positioning (`cbk market derivatives`), and `1d/7d` stablecoin net mints / TVL shifts (`cbk assets onchain`) on core crypto names.
2. **Overnight 8-Ks & Non-Plan Insiders**: Only material `formType == "8-K"` (or high-impact `deal`/`exec`/`earn`) disclosures and discretionary Form 4 buys/sells (explicitly state "None overnight" rather than padding with stale items).
3. **Notable KOL Stance Reversals**: Who flipped, on which symbol, from what prior stance, and why.
4. **Today's Catalyst, Supply-Unlock & Macro Docket**: Exact UTC/ET macro release times (consensus vs prior), watchlist earnings/splits/IPO listings, and 7-day IPO lockup / Crypto cliff unlock hazards (`nominalUnlockDateEt` vs `effectiveTradeDateEt`, `pctOfCirculatingOrFloat`, rolled-in tranches, and overnight `Form 144` / `8-K` waiver alerts).

Attach `citations` (`sourceId`, `occurredAtUtc`, `tradingDateEt`, `sourceUrl`) to every print. Morning Desk Brief is strictly **read-only**.
