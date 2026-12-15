---
name: query-cuebook
description: Core Cuebook OpenCLI entrypoint for real-time market quotes, candles, technicals, equity options GEX/OI/whale positioning, crypto perpetual derivatives & forced liquidations, asset profiles, IPO/token lockup schedules, SEC XBRL financials, 10-K value chains, DeFi TVL/protocol revenue/stablecoin net mints, company filing announcements, 13F/Form 4 smart money, CEX reserve netflows & Hyperliquid whale positioning, KOL track records, Polymarket odds, personal watchlists, and watch rule compilation via cbk. Enforces channel-aware readiness checks, user-confirmed CLI installation, zero-secret split-flow device login, dynamic schema lookup, and /tmp JSON redirection across 10 domains.
license: MIT. See LICENSE in the repository root.
compatibility: Requires POSIX shell, curl, and Node.js 20+ to run the thin zero-dependency Cuebook CLI (cbk >= 0.3.0). Covers 40 catalog methods across 10 domains (38 read-only methods plus 2 confirmation-gated watch:write methods protected by exit 10); never installs cbk, approves browser auth, or passes --yes without explicit user confirmation.
---

# Query Cuebook (OpenCLI Core Entrypoint)

Provide structured, citation-backed financial intelligence through the thin dynamic Cuebook CLI (`cbk`). Keep CLI mechanics concise in user-facing prose while strictly enforcing installation consent, zero-secret authentication, `exit 10` write confirmation, and channel bucket alignment across Cuebook's 10 OpenCLI domains.

## 1. Channel & Server Bucket Contract

Before running any command, read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json`:

- `channel`: `"production"` (`https://cuebook.app`) or `"development"` (`<web_origin>`).
- `install_script_url`: official `install.sh` endpoint (`https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh`).
- **PATH prefix**: Always invoke `cbk` as `PATH="$HOME/.local/bin:$PATH" cbk ...` so default `~/.local/bin/cbk` installations resolve reliably in non-login agent shells.
- **Development server bucket (`--server` / `CUEBOOK_SERVER_URL`)**: `cbk` buckets both `pending-auth.json` and `credentials.json` by `serverOrigin`. Whenever `channel === "development"`, export `CUEBOOK_SERVER_URL="<web_origin>"` or append `--server <web_origin>` to **every** `cbk` command (`whoami`, `auth login --no-wait`, `auth login --complete`, `schema`, and all domain commands). Never mix `cuebook.app` and `<web_origin>` across `--no-wait` and `--complete` (which would hit the wrong bucket and fail with `NO_PENDING_AUTH`).

## 2. Mandatory Readiness Check

Run this sequence before executing domain queries in a new session:

1. **Version check (`>= 0.3.0`)**:
   ```bash
   PATH="$HOME/.local/bin:$PATH" cbk --version
   ```
   - If `cbk` is missing or its version is `< 0.3.0`, **STOP and NEVER auto-install silently**.
   - Show the user the exact official install command from `assets/plugin/distribution-channel-v1.json`:
     ```bash
     curl -fsSL <install_script_url> | sh
     ```
   - Ask for one explicit confirmation to install or upgrade `~/.local/bin/cbk`. Only after the user confirms, run the command once and re-verify `PATH="$HOME/.local/bin:$PATH" cbk --version`.

2. **Identity, scope, and entitlement check**:
   ```bash
   # Production channel:
   PATH="$HOME/.local/bin:$PATH" cbk whoami --json
   # Development channel (when channel === "development"):
   PATH="$HOME/.local/bin:$PATH" cbk whoami --json --server <web_origin>
   ```
   - **Ready**: If `whoami` exits `0` and `data.accessTier` is `"allowlist"` or `"pro_membership"`, proceed directly to the user's query.

3. **Branch A — Not logged in (`exit 2`: `CLI_AUTH_REQUIRED` / `ACCESS_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED`)**:
   - Start a zero-secret non-blocking Split-Flow device authorization request (default `--domain all`, or least-privilege `--domain <d1,d2>` / `--scope <s1,s2>`):
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json [--domain <d1,d2>] [--server <web_origin>]
     ```
   - Share **only** `verificationUrl` and the 8-character `userCode` with the user. **Never** echo, log, or persist `deviceCode`, `cbk_at_*`, `cbk_rt_*`, or `cbk_pat_*` secrets.
   - Wait for the user to reply that browser approval at `verificationUrl` is complete, then finalize once against the **exact same server origin**:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server <web_origin>]
     ```
   - Re-run `cbk whoami --json [--server <web_origin>]` to confirm `data.accessTier`.

4. **Branch B — Logged in, subscription needed (`whoami` exits `0` with `data.accessTier === "none"`, or a command exits `2` with `reason === "SUBSCRIPTION_REQUIRED"`)**:
   - The local CLI session is already authenticated—**do NOT re-run `cbk auth login`**.
   - Direct the user to open `<web_origin>/cli/auth` (`https://cuebook.app/cli/auth` or `<web_origin>/cli/auth`) to activate Pro membership with stablecoins (USDC/USDT; monthly, quarterly, or annual).
   - Once the user confirms on-chain payment is credited, immediately re-run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json [--server <web_origin>]` to verify `data.accessTier` is now `"pro_membership"` (or `"allowlist"`), then run the requested query.

5. **Scope step-up & transport errors**:
   - On `exit 2` with `reason === "INSUFFICIENT_SCOPE"`, inspect `missingScopes` and run:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --scope <s1,s2> --json [--server <web_origin>]
     # After user browser approval:
     PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server <web_origin>]
     ```
   - Do **not** trigger `auth login` for transient DNS, TLS, proxy, timeout, or `5xx` errors (`exit 1`).

## 3. Dynamic Schema Discovery, Array Syntax & Context Discipline

See [OpenCLI Command Reference](references/opencli-command-reference.md) for all 10 domains, 11 `CLI_SCOPES`, and 40 catalog methods.

- **Inspect live parameter schemas on demand**:
  ```bash
  PATH="$HOME/.local/bin:$PATH" cbk schema --json [--server <web_origin>]
  PATH="$HOME/.local/bin:$PATH" cbk schema filings --json [--server <web_origin>]
  PATH="$HOME/.local/bin:$PATH" cbk schema watch --json [--server <web_origin>]
  ```
- **Positional variadic vs named `string_array` syntax**:
  - Positional variadic arguments use spaces: `cbk market quote NVDA BTC --json`.
  - Named `string_array` flags (`--tickers`, `--domains`, `--types`, `--status`) **always use comma-separated values with no spaces**: `--tickers NVDA,TSM`, `--domains sec.gov,reuters.com`, `--types earnings,stock_split,ipo_listing,ipo_lockup,token_unlock`, `--status upcoming,priced`.
- **Redirect large JSON outputs to `/tmp/*.json`**:
  ```bash
  PATH="$HOME/.local/bin:$PATH" cbk pack +ticker NVDA --json [--server <web_origin>] > /tmp/cbk-nvda-pack.json
  jq '{asOf: .meta.asOf, citations: (.citations | length), summary: .data}' /tmp/cbk-nvda-pack.json
  ```

## 4. Domain Routing Guide

- **Quotes, candles, technicals, capital flow, market pulse, equity options, & crypto perpetual derivatives (`market:read`)**:
  `cbk market quote NVDA BTC --json`, `cbk market candles NVDA --interval 1d --venue primary --limit 60 --json` (`--venue primary|off_session|auto`; daily/weekly intervals default to primary-exchange regular-session candles and return explicit `provider` and `pricingPurpose` fields), `cbk market technicals NVDA --json`, `cbk market flow NVDA --json` (for crypto tickers such as `cbk market flow BTC --json`, natively appends `openInterestUsd`, `fundingSpread8h`, `globalLongShortRatio`, `topTraderLongShortRatio`, and `liquidations24hUsd`), `cbk market overview --json`, `cbk market options NVDA [--section all|summary|exposure|oi|earnings|whales|history] [--days 30] [--expiration YYYY-MM-DD] [--limit 20] --json` (US equity options GEX/DEX walls, OI positioning, unusual whale prints, earnings implied vs actual moves, and daily ATM IV/PCR history), `cbk market derivatives BTC [--section all|positioning|long_short|liquidations] --json` (crypto-only: cross-venue perpetual OI & 8h/annualized funding across `Binance/Bybit/Hyperliquid/OKX`, top-trader vs global retail L/S ratios & smart-vs-retail divergence across `Binance/OKX/Bybit`, and `1h/4h/24h` forced liquidations across `OKX/Bybit` + `Binance 1s` floor; fails with `UNSUPPORTED_ASSET_CLASS` on equity tickers).
- **Asset resolution, theme purity, SEC XBRL financials, 10-K value chains, cross-platform discussion, lockup/unlock schedules, & crypto on-chain fundamentals (`assets:read`)**:
  `cbk assets search "<query>" --json` (bind exact symbols only), `cbk assets profile NVDA --json` (includes fundamentals, `themes[].purity`, and `revenueSharePct`), `cbk assets financials NVDA --limit 8 --json` (standardized SEC XBRL quarterly/annual/TTM revenue, operating income/OPM, net income, R&D, OCF/CapEx/FCF, cash & debt, market cap/trailing P/E, and recent earnings consensus comparisons), `cbk assets chain NVDA --limit 20 --json` (10-K `peerSymbol`, `relationKind`, `confidence`, `evidenceText`), `cbk assets discussion NVDA --days 30 --locale en --json` (hourly mention counts plus top X, YouTube, podcast, and newsletter cards), `cbk assets lockup <TICKER> --json` (US IPO/secondary lockup & major Crypto vesting schedules, split-adjusted tranches with `nominalUnlockDateEt` vs `effectiveTradeDateEt`, `rolledInUnits` / `waivedOutUnits`, `pctOfCirculatingOrFloat`, conditional `priceGate` / `earningsGate`, `revisionEvents` such as `8-K` underwriter waivers and `Form 144` notices, and `realizedSellSignals`), `cbk assets onchain ETH [--section all|tvl|revenue|stablecoins] --json` (crypto-only: protocol & native chain DeFi TVL, `24h/7d/30d` protocol fees, revenue & token-holder revenue via `DefiLlama`, and chain/token stablecoin circulating supply & `1d/7d/30d` net mint flows; fails with `UNSUPPORTED_ASSET_CLASS` on equity tickers).
- **Company announcements & SEC filing metadata (`filings:read`)**:
  `cbk filings list NVDA --limit 10 --json` (filter SEC Form `8-K`, `10-K`, or `10-Q` via response `formType`, e.g. `select(.formType == "8-K")`; `--kind` filters only the 13 business categories `earn|exec|deal|ma|debt|offer|holder|vote|annual|quarter|buyback|restr|other`).
- **13F institutions, Form 4 insiders, Congress, person wealth, & crypto on-chain smart money (`smart:read`)**:
  `cbk smart holders NVDA --json`, `cbk smart insiders NVDA [--non-plan-only] --json` (returns all Form 4 transactions including linked dual-class shares by default; pass `--non-plan-only` to filter out 10b5-1 scheduled plans), `cbk smart congress --sym NVDA --json`, `cbk smart person "Jensen Huang" --json`, `cbk smart onchain [TICKER] [--sym <SYM>] [--section all|cex_flow|hl_whales] [--limit 20] --json` (crypto-only: global or single-asset Top 10 CEX clean reserve `24h/7d` coin & USD netflows via `DefiLlama` excluding exchange own tokens, plus Hyperliquid Top 100 whale net exposure, long/short bias, top positions, and `[-15%, +15%]` `1%`-bucket liquidation clusters; fails with `UNSUPPORTED_ASSET_CLASS` when given an equity ticker).
- **KOL bull/bear stances, reversals, settled win rates (`kol:read`)**:
  `cbk kol stances NVDA --json`, `cbk kol shifts --sym NVDA --json`, `cbk kol profile <handle|subjectKey> --json`.
- **Hot events, Cue cards, web viewpoints, Polymarket odds (`scout:read`)**:
  `cbk scout hot --json`, `cbk scout cues --sym NVDA --json`, `cbk scout web "Fed rate path" --domains federalreserve.gov,wsj.com --json`, `cbk scout odds "Fed cut" --json`.
- **Upcoming catalysts, IPO calendar, & macro prints (`calendar:read`)**:
  `cbk calendar upcoming [--tickers NVDA,TSM] [--types earnings,stock_split,ipo_listing,ipo_lockup,token_unlock] [--days 14] --json` (`--types` is a comma-separated `string_array` with no spaces; unlock items sort by actionable `effectiveTradeDateEt` and surface both `nominalUnlockDateEt` and `effectiveTradeDateEt`, `unlockTiming`, and `pctOfCirculatingOrFloat`), `cbk calendar ipo [--status upcoming,priced,listed] [--days 30] [--limit 30] --json`, `cbk calendar macro --days 14 --json`.
- **One-shot research packs (`pack:read`)**:
  `cbk pack +ticker NVDA --json` (automatically attaches `lockupOverview` with `nextUnlock` dual dates, `pctOfCirculatingOrFloat`, and `activePriceGates`; for crypto tickers such as `cbk pack +ticker BTC --json`, natively attaches `derivatives`, `onchainFundamentals`, and `onchainSmartMoney` summaries alongside `flow` perp/liquidation metrics), `cbk pack +story "HBM3E supply" --json`, `cbk pack +variant "<thesis>" --tickers NVDA,MU --json`.
- **Personal following, watchlist, & saved Cues (`me:read`)**:
  `cbk me following [--type all|assets|kols] [--limit 50] --json` (compatible with `cbk me watchlist`; use `--type assets` to query followed assets only or `--type kols` to query followed KOLs only, and pass any returned `kols[].subjectKey` (`person:<uuid>` or `channel:<uuid>`) directly to `cbk kol profile <subjectKey> --json` to drill into that KOL's profile and recent viewpoints), `cbk me watchlist --limit 50 --json`, `cbk me cues --limit 20 --json`.
- **Watch rule compiler & confirmation-gated sentinels (`watch:read`, `watch:write`)**:
  `cbk watch compile "<rule>" --sym <TICKER> [--tickers T1,T2] [--locale en] [--tz America/New_York] --json` (`watch:read`, zero-write compiler returning `compiledLegs`, `createPayloads[]`, `coverageGaps`, and `planWarnings`), `cbk watch list [--bucket watching|triggered|ended|all] [--sym <TICKER>] [--limit 20] [--locale en] --json` (`watch:read`), `cbk watch create --sym <TICKER> [--text "<rule>"] [--label "<label>"] [--capability <cap>] [--event-date YYYY-MM-DD] [--price-level <num> --price-op gte|lte] ... --yes --json` (`watch:write`), `cbk watch stop <TODO_ID> --yes --json` (`watch:write`).

For specialized institutional workflows, route to sibling Skills when appropriate: `variant-hunter`, `chain-dispersion`, `morning-desk-brief`, or `portfolio-watch` (recurring checks on the user's own holdings).

## 5. Read-Only Default & `exit 10` Write Confirmation Boundary

- **38 of the 40** OpenCLI catalog methods are strictly **read-only** (`risk: "read"`, `:read` scopes only).
- **Asset-class guardrails (`UNSUPPORTED_ASSET_CLASS`)**: The three crypto-native intelligence methods (`market.derivatives.get` / `cbk market derivatives`, `assets.onchain.get` / `cbk assets onchain`, and `smart.onchain.get` / `cbk smart onchain`) support crypto symbols only (plus global mode on `cbk smart onchain`); invoking them with an equity ticker returns HTTP 400 `UNSUPPORTED_ASSET_CLASS` (`exit 1`). Conversely, `market.options.get` (`cbk market options`) targets US equities.
- Only **2 methods**—`watch.items.create` (`cbk watch create`) and `watch.items.stop` (`cbk watch stop`)—carry `risk: "write"` (`watch:write`). Both are enforced by a server-side confirmation gate (`412 CONFIRMATION_REQUIRED` / CLI **`exit 10`** when invoked without `--yes`).
- Always compile or preview watch rules in read-only mode (`cbk watch compile`) or allow the `exit 10` preview first, present the exact `createPayloads[]` parameters or `<TODO_ID>` to the user, and pass `--yes` **only after explicit user confirmation**.
- Do not fabricate or invoke retired commands. Always verify live commands via `cbk schema [domain] --json` when in doubt.

## 6. Evidence & Citation Standards

- Ground every numeric claim, filing disclosure, insider trade, and event date in the `citations` array (`sourceId`, `sourceType`, `occurredAtUtc`, `tradingDateEt`, `sourceUrl`) and `meta.asOf` timestamp returned by `cbk`.
- Preserve `warnings` honestly when upstream data is partial or delayed; never fabricate missing metrics or prices.
