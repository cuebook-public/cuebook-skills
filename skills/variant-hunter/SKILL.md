---
name: variant-hunter
description: Institutional variant-perception research workflow via Cuebook OpenCLI (cbk). Maps street and KOL consensus first, collides it against SEC XBRL financials, forward guidance & consensus estimates, IPO/token lockup & supply overhang (cbk assets lockup), US equity/ETF options & short-selling intelligence (cbk market options, cbk market short), crypto perpetual derivatives & on-chain fundamentals/smart money (cbk market derivatives, cbk assets onchain, cbk smart onchain), company filings & earnings call transcripts, non-plan Form 4 / Form 144 prints, institutional flow, and Polymarket odds, and compiles read-only watch kill-switch sentinels (cbk watch compile) for a citation-backed Variant View Desk Note.
license: MIT. See LICENSE in the repository root.
compatibility: Requires POSIX shell, curl, and Node.js 20+ with Cuebook CLI (cbk >= 0.3.0). Read-only by default (including zero-write cbk watch compile); optional watch sentinel activation requires exit-10 user confirmation (--yes). Never installs cbk, approves auth, or writes sentinels silently.
---

# Variant Hunter (Consensus vs Primary-Fact Desk Note)

Surface institutional-grade variant perceptions where priced-in street consensus diverges from primary regulatory filings, supply/lockup schedules, real-money insider behavior, equity options or crypto perpetual positioning, on-chain fundamentals and whale/CEX flows, institutional flow, or prediction-market pricing.

## 1. Channel & Readiness Gate

Read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json` first:

1. **Channel bucket**: When `channel === "development"`, export `CUEBOOK_SERVER_URL="<web_origin>"` or append `--server <web_origin>` to **every** `cbk` command (`whoami`, `auth login --no-wait`, `auth login --complete`, `schema`, and all domain calls). Always prefix commands with `PATH="$HOME/.local/bin:$PATH"`.
2. **CLI version check**: Run `PATH="$HOME/.local/bin:$PATH" cbk --version`. If `cbk` is absent or `< 0.3.0`, **never auto-install silently**—display `curl -fsSL <install_script_url> | sh` from `assets/plugin/distribution-channel-v1.json`, obtain one explicit user confirmation, and then install.
3. **Auth vs subscription check**: Run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json [--server <web_origin>]`.
   - **Not logged in (`exit 2`: `CLI_AUTH_REQUIRED` / `ACCESS_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED`)**: Run zero-secret Split-Flow login with matching server flags on both steps:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json --domain pack,scout,kol,assets,filings,smart,market,calendar,watch [--server <web_origin>]
     # Present ONLY verificationUrl and userCode; after user confirms browser approval:
     PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server <web_origin>]
     ```
   - **Logged in, subscription needed (`whoami` exits `0` with `data.accessTier === "none"`, or a command exits `2` with `SUBSCRIPTION_REQUIRED`)**: Do **not** rerun `cbk auth login`. Direct the user to `<web_origin>/cli/auth` to activate Pro membership with USDC/USDT stablecoins (monthly/quarterly/annual); once paid, re-verify `cbk whoami --json [--server <web_origin>]` and proceed.
   - **Scope step-up (`INSUFFICIENT_SCOPE`)**: Run `cbk auth login --no-wait --scope <s1,s2> --json [--server <web_origin>]` -> user approval -> `cbk auth login --complete --json [--server <web_origin>]`.
4. If any flag is uncertain, inspect `PATH="$HOME/.local/bin:$PATH" cbk schema [domain] --json [--server <web_origin>]`. Named `string_array` flags (`--tickers`, `--domains`, `--types`) always use comma-separated values with no spaces.

## 2. Four-Step Variant Hunting Workflow

Redirect multi-source JSON outputs to `/tmp/cbk-variant-*.json` and inspect them selectively with `jq` or `node -e` so large filing excerpts never flood context.

### Step 1: Frame the Priced-In Consensus
Establish what the market and vocal commentators currently believe before hunting for cracks:
```bash
PATH="$HOME/.local/bin:$PATH" cbk pack +variant "<thesis_or_debate>" --tickers <T1,T2> --json [--server <web_origin>] > /tmp/cbk-variant-pack.json
PATH="$HOME/.local/bin:$PATH" cbk scout web "<ticker_or_theme> consensus expectations" --json [--server <web_origin>] > /tmp/cbk-variant-web.json
PATH="$HOME/.local/bin:$PATH" cbk kol stances <PRIMARY_TICKER> --limit 10 --json [--server <web_origin>] > /tmp/cbk-variant-kol.json
```
Optionally add `cbk kol shifts --sym <PRIMARY_TICKER> --limit 10 --json` to spot early defections among tracked commentators.

### Step 2: Collide Consensus Against Primary Hard Facts & Supply Overhang
Test every consensus assumption against standardized SEC XBRL financials, IPO/token lockup schedules, recent corporate filings, non-routine insider money, institutional tape, and live odds:
```bash
# First-stop financial verification: decompose operating income/OPM vs non-operating gains/losses, R&D, OCF/CapEx/FCF shifts, cash & debt, and recent earnings consensus comparisons
PATH="$HOME/.local/bin:$PATH" cbk assets financials <PRIMARY_TICKER> --limit 8 --json [--server <web_origin>] > /tmp/cbk-variant-financials.json

# Primary supply & lockup audit (recent US IPOs/secondary offerings & major Crypto): split-adjusted tranches, Unlock / Float Ratio (pctOfCirculatingOrFloat), rolledInUnits, conditionSpec.priceGate, Form 144 / 8-K waiver revisionEvents, and realizedSellSignals
PATH="$HOME/.local/bin:$PATH" cbk assets lockup <PRIMARY_TICKER> --json [--server <web_origin>] > /tmp/cbk-variant-lockup.json

# Recent company announcements & SEC filings (filter by formType e.g. "8-K"/"10-K"/"10-Q" in JSON; never pass form types to --kind)
PATH="$HOME/.local/bin:$PATH" cbk filings list <PRIMARY_TICKER> --limit 10 --json [--server <web_origin>] > /tmp/cbk-variant-filings.json

# Open-market (non-10b5-1) executive transactions & 13F positioning (defaults to all Form 4 including linked dual-class shares; pass --non-plan-only to isolate discretionary trades)
PATH="$HOME/.local/bin:$PATH" cbk smart insiders <PRIMARY_TICKER> --non-plan-only --limit 15 --json [--server <web_origin>] > /tmp/cbk-variant-insiders.json

# Institutional order flow, current quote context, prediction-market pricing, and 30-day catalyst/unlock calendar
PATH="$HOME/.local/bin:$PATH" cbk market flow <PRIMARY_TICKER> --json [--server <web_origin>] > /tmp/cbk-variant-flow.json
PATH="$HOME/.local/bin:$PATH" cbk scout odds "<macro_or_catalyst_topic>" --json [--server <web_origin>] > /tmp/cbk-variant-odds.json
PATH="$HOME/.local/bin:$PATH" cbk calendar upcoming --tickers <PRIMARY_TICKER> --types earnings,stock_split,ipo_listing,ipo_lockup,token_unlock --days 30 --limit 10 --json [--server <web_origin>] > /tmp/cbk-variant-cal.json

# US Equity/ETF options positioning collision (US equities and ETFs): GEX/DEX dealer gamma exposure, call/put OI walls, earningsMoves/eventMoves, and unusual whale prints
PATH="$HOME/.local/bin:$PATH" cbk market options <PRIMARY_TICKER> --json [--server <web_origin>] > /tmp/cbk-variant-options.json

# Crypto-native triad collision (crypto tickers only; skip on equities to avoid UNSUPPORTED_ASSET_CLASS):
# 1) Cross-venue perpetual OI/funding (Binance/Bybit/Hyperliquid/OKX), top-trader vs global retail L/S divergence (binanceSmartVsRetailDivergence), and 1h/4h/24h forced liquidations
PATH="$HOME/.local/bin:$PATH" cbk market derivatives <PRIMARY_TICKER> --json [--server <web_origin>] > /tmp/cbk-variant-derivatives.json
# 2) DefiLlama protocol/chain TVL, 24h/7d/30d protocol fees/revenue/holdersRevenue24hUsd, and stablecoin supply & 1d/7d/30d net mints
PATH="$HOME/.local/bin:$PATH" cbk assets onchain <PRIMARY_TICKER> --json [--server <web_origin>] > /tmp/cbk-variant-onchain.json
# 3) Top 10 CEX clean reserve 24h/7d coin & USD netflows + Hyperliquid Top 100 whale net exposure & [-15%, +15%] liquidation clusters (liquidationClusters15Pct)
PATH="$HOME/.local/bin:$PATH" cbk smart onchain <PRIMARY_TICKER> --json [--server <web_origin>] > /tmp/cbk-variant-smart-onchain.json
```
For US equities and ETFs, test narrative sentiment against `cbk market options <PRIMARY_TICKER>` (dealer GEX/OI walls, `putCallOiRatio`, `earningsMoves`/`eventMoves`, skew, and unusual `whaleTrades[]`). For Crypto assets, collide consensus against the native triad: `cbk market derivatives <PRIMARY_TICKER>` (funding crowding, `binanceSmartVsRetailDivergence`, and `1h/4h/24h` liquidation flushes), `cbk assets onchain <PRIMARY_TICKER>` (protocol/chain TVL vs valuation, real token-holder cash flow `holdersRevenue24hUsd`, and `1d/7d/30d` stablecoin net mints), and `cbk smart onchain <PRIMARY_TICKER>` (Top 10 CEX clean-reserve `24h/7d` net inflows/outflows plus Hyperliquid Top 100 whale net bias and `[-15%, +15%]` `liquidationClusters15Pct`).

For recent US equities (IPOs/secondary offerings) and major Crypto assets, explicitly collide street narrative against `cbk assets lockup`:
- **Unlock / Float Ratio (`pctOfCirculatingOrFloat`) & Rollover Overhang**: Check whether unreached earlier tranches (`rolledInUnits`) stacked into an upcoming cliff (`nominalUnlockDateEt` vs actionable `effectiveTradeDateEt`).
- **Multi-Tranche Price-Gate Distance (`conditionSpec.priceGate`)**: Compare `adjustedThresholdPrice`, `qualifiedDaysCount` vs `minQualifyingDays`, and `distanceToTriggerPct` to detect stealth supply walls just above spot.
- **Intended vs Realized Selling Conversion**: Cross-check `revisionEvents` (SEC `Form 144` `rule144_notice`, `8-K` `underwriter_waiver`) against `realizedSellSignals` and discretionary `cbk smart insiders --non-plan-only` prints (or `cbk smart onchain` CEX net inflows for crypto) to tell whether unlocked holders are dumping or holding tight.

### Step 3: Define Objective Falsification & Compile Watch Kill-Switch Sentinels
Every credible variant thesis needs explicit, dated conditions that prove it wrong. Derive concrete falsification checkpoints from `calendar upcoming`, `assets financials`, `assets lockup`, `assets onchain`, `filings list`, `smart insiders`, `smart onchain`, `market flow`, `market options`, `market derivatives`, and `scout odds`, then compile key unlock windows (`effectiveTradeDateEt`), `conditionSpec.priceGate` thresholds, or thesis-invalidation price/insider triggers into structured watch drafts via **read-only** `cbk watch compile`:
```bash
PATH="$HOME/.local/bin:$PATH" cbk watch compile "<falsification_or_unlock_price_gate_rule>" --sym <PRIMARY_TICKER> --json [--server <web_origin>] > /tmp/cbk-variant-watch.json
```
- `cbk watch compile` (`watch:read`) performs **zero database writes** and returns `compiledLegs`, `createPayloads[]`, `coverageGaps`, and `planWarnings`.
- Surface the compiled `createPayloads[]` alongside each falsification checkpoint in the note. If the user asks to activate a sentinel, enforce the **`exit 10` (`CONFIRMATION_REQUIRED`)** boundary: running `cbk watch create` without `--yes` exits `10`—never pass `--yes` silently; present the exact `cbk watch create --sym <PRIMARY_TICKER> ... --yes --json` command and execute it **only after explicit user confirmation**.

### Step 4: Synthesize the Variant View Desk Note
Follow [Variant Note Rubric](references/variant-note-rubric.md) to deliver a tight, institutional-grade note:
1. **Executive Variant Call**: One-paragraph statement of where consensus is anchored vs what primary evidence shows.
2. **Consensus vs Fact Collision Table**: Side-by-side rows pairing each consensus claim with primary counter-evidence (`assets financials`, `assets lockup`, `assets onchain`, `filings list`, `smart insiders`, `smart onchain`, `market flow`, `market options`, `market derivatives`, `scout odds`) and exact `citations` (`sourceId`, `occurredAtUtc`, `tradingDateEt`, `sourceUrl`).
3. **Catalyst & Supply Window**: Dated upcoming events from `calendar upcoming` and `assets lockup` (`nominalUnlockDateEt` vs `effectiveTradeDateEt`) that force the market to re-price the gap.
4. **Falsification & Watch Kill-Switch Checkpoints**: Observable invalidation conditions, read-only `cbk` verification commands, and compiled `createPayloads[]` drafts (with `exit 10` `--yes` user confirmation gating for live activation).

If primary evidence actually **confirms** consensus instead of contradicting it, say so plainly—never manufacture a fake contrarian angle when the data agrees with the street.
