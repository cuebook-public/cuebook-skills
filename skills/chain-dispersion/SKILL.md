---
name: chain-dispersion
description: SEC 10-K value-chain transmission and second-order laggard screening workflow via Cuebook OpenCLI (cbk). Expands verified customer, supplier, and competitor graphs via cbk assets chain, verifies peer theme purity (pure/meaningful) and revenueSharePct via cbk assets profile, and cross-checks real-time quotes, institutional flow, and 13F holders to surface high-linkage laggards.
license: Proprietary. Cuebook official Agent Skill; see the repository README for terms.
compatibility: Requires POSIX shell, curl, and Node.js 20+ with Cuebook CLI (cbk >= 0.2.0). Strictly read-only workflow; never installs cbk or approves auth without explicit user confirmation.
---

# Chain Dispersion (10-K Supply-Chain & Second-Order Laggards)

Identify high-conviction second-order opportunities when a first-order anchor asset reprices on earnings, capex, product launches, or macro policy while its SEC 10-K verified suppliers and customers with `pure` or `meaningful` business exposure lag behind.

## 1. Channel & Readiness Gate

Read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json` before invoking `cbk`:

1. **Channel bucket**: When `channel === "development"`, export `CUEBOOK_SERVER_URL="https://cuebook.xyz"` or append `--server https://cuebook.xyz` to **every** `cbk` call (`whoami`, `auth login --no-wait`, `auth login --complete`, `schema`, and all domain calls). Prefix all invocations with `PATH="$HOME/.local/bin:$PATH"`.
2. **CLI version check**: Run `PATH="$HOME/.local/bin:$PATH" cbk --version`. If `cbk` is missing or `< 0.2.0`, **never auto-install silently**—show `curl -fsSL <install_script_url> | sh` from `assets/plugin/distribution-channel-v1.json` and ask for one explicit user confirmation before installing.
3. **Auth vs subscription check**: Run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json [--server https://cuebook.xyz]`.
   - **Not logged in (`exit 2`: `CLI_AUTH_REQUIRED` / `ACCESS_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED`)**: Run zero-secret Split-Flow login with identical server flags on both steps:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json --domain assets,market,smart,filings [--server https://cuebook.xyz]
     # Show ONLY verificationUrl and userCode; once user confirms browser approval:
     PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server https://cuebook.xyz]
     ```
   - **Logged in, subscription needed (`whoami` exits `0` with `data.accessTier === "none"`, or a call exits `2` with `SUBSCRIPTION_REQUIRED`)**: Do **not** rerun `cbk auth login`. Direct the user to `<web_origin>/cli/auth` to activate Pro membership with USDC/USDT stablecoins; after payment confirmation, re-run `cbk whoami --json [--server https://cuebook.xyz]` and proceed.
   - **Scope step-up (`INSUFFICIENT_SCOPE`)**: Run `cbk auth login --no-wait --scope <s1,s2> --json [--server https://cuebook.xyz]` -> user approval -> `cbk auth login --complete --json [--server https://cuebook.xyz]`.
4. Check `PATH="$HOME/.local/bin:$PATH" cbk schema assets --json [--server https://cuebook.xyz]` if any parameter detail is needed.

## 2. Three-Stage Dispersion Workflow

Redirect multi-node graph, profile, and quote payloads to `/tmp/cbk-chain-*.json` and filter with `jq` or `node -e`.

### Stage 1: Expand the 10-K Graph (`assets chain`) & Verify Purity (`assets profile`)
First pull the anchor's profile and its SEC 10-K relationship graph, then inspect candidate peer profiles to check theme purity and revenue exposure:
```bash
# 1) Anchor snapshot + 10-K relationship graph (peerSymbol, relationKind, confidence, evidenceText, filedAt, source)
PATH="$HOME/.local/bin:$PATH" cbk assets profile <ANCHOR_TICKER> --json [--server https://cuebook.xyz] > /tmp/cbk-chain-anchor.json
PATH="$HOME/.local/bin:$PATH" cbk assets chain <ANCHOR_TICKER> --limit 20 --json [--server https://cuebook.xyz] > /tmp/cbk-chain-graph.json

# 2) Verify candidate peer exposure purity (themes[].purity and revenueSharePct live on assets profile)
PATH="$HOME/.local/bin:$PATH" cbk assets profile <PEER_1> --json [--server https://cuebook.xyz] > /tmp/cbk-chain-peer-1.json
PATH="$HOME/.local/bin:$PATH" cbk assets profile <PEER_2> --json [--server https://cuebook.xyz] > /tmp/cbk-chain-peer-2.json
```
- From `cbk assets chain <ANCHOR_TICKER>`, extract verified `peerSymbol`, `relationKind` (`supplier`, `customer`, `competitor`), `confidence`, and 10-K `evidenceText`.
- From `cbk assets profile <PEER>`, inspect `themes[].purity` and `revenueSharePct`: retain **`pure`** and **`meaningful`** second-order peers while discarding diversified conglomerates where the shared theme is immaterial.
- Never invent unverified theme cousins; every candidate must trace back to `cbk assets chain` or an explicit `cbk filings scan` disclosure.

### Stage 2: Measure Price Dispersion, Capital Flow & Institutional Sponsorship
Batch real-time quotes (positional space-separated symbols, up to 20 per call) across the anchor and verified `pure` / `meaningful` peers, then inspect flow and 13F sponsorship on the top laggards:
```bash
# Batch real-time quotes (space-separated positional tickers) to measure anchor-vs-peer return dispersion
PATH="$HOME/.local/bin:$PATH" cbk market quote <ANCHOR_TICKER> <PEER_1> <PEER_2> <PEER_3> --json [--server https://cuebook.xyz] > /tmp/cbk-chain-quotes.json

# Deep-check capital flow and 13F institutional holders for top lagging candidates
PATH="$HOME/.local/bin:$PATH" cbk market flow <PEER_1> --json [--server https://cuebook.xyz] > /tmp/cbk-chain-flow-1.json
PATH="$HOME/.local/bin:$PATH" cbk smart holders <PEER_1> --limit 10 --json [--server https://cuebook.xyz] > /tmp/cbk-chain-holders-1.json
```
Optionally run `cbk market technicals <PEER_1> --json` or `cbk filings scan <PEER_1> --kw "<anchor_name>" --forms 10-K,10-Q --limit 3 --json` (comma-separated `--forms`) to verify contract pass-through, backlog timing, or bottleneck pricing power.

### Stage 3: Deliver the Second-Order Dispersion Matrix
Follow [Dispersion Screening Guide](references/dispersion-screening-guide.md) to rank candidates clearly:
1. **Anchor Impulse Summary**: What moved `<ANCHOR_TICKER>` (price/session change, volume, fundamental driver) with `meta.asOf` and `citations`.
2. **Ranked Second-Order Dispersion Table**: Columns for Peer Ticker, 10-K `relationKind` & `evidenceText` (`cbk assets chain`), Theme Purity (`pure` / `meaningful` & `revenueSharePct` from `cbk assets profile`), Return Gap vs Anchor (`cbk market quote`), Capital Flow Signal (`cbk market flow`), 13F Sponsorship (`cbk smart holders`), and `citations`.
3. **Fundamental Lag vs Catch-Up Filter**: Distinguish genuine catch-up candidates (verified 10-K linkage + `pure`/`meaningful` profile purity + constructive flow/13F + temporary attention lag) from justified laggards (share loss, customer insourcing, or balance-sheet stress).

Chain Dispersion is strictly **read-only**. Never create watch rules unless the user explicitly asks; if requested, preview with `cbk watch compile` first and enforce the `exit 10` (`--yes`) confirmation gate without auto-retrying writes.
