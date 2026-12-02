---
name: chain-dispersion
description: SEC 10-K value-chain transmission and second-order laggard screening workflow via Cuebook OpenCLI (cbk). Expands verified customer, supplier, and competitor graphs with pure/meaningful revenue purity filters, then cross-checks real-time quotes, institutional flow, and 13F holders to surface high-linkage laggards.
license: Proprietary. Cuebook official Agent Skill; see the repository README for terms.
compatibility: Requires POSIX shell, curl, and Node.js 20+ with Cuebook CLI (cbk >= 0.2.0). Strictly read-only workflow; never installs cbk or approves auth without explicit user confirmation.
---

# Chain Dispersion (10-K Supply-Chain & Second-Order Laggards)

Identify high-conviction second-order opportunities when a first-order anchor asset reprices on earnings, capex, product launches, or macro policy while its SEC 10-K verified `pure` or `meaningful` suppliers and customers lag behind.

## 1. Channel & Readiness Gate

Read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json` before invoking `cbk`:

1. **Channel flag**: When `channel === "development"`, append `--server https://cuebook.xyz` to **every** `cbk` call. Prefix all invocations with `PATH="$HOME/.local/bin:$PATH"`.
2. **CLI version check**: Run `PATH="$HOME/.local/bin:$PATH" cbk --version`. If `cbk` is missing or `< 0.2.0`, **never auto-install silently**—show `curl -fsSL <install_script_url> | sh` from `assets/plugin/distribution-channel-v1.json` and ask for one explicit user confirmation before installing.
3. **Auth & entitlement check**: Run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json [--server https://cuebook.xyz]`.
   - On `exit 2` (`CLI_AUTH_REQUIRED` or `INSUFFICIENT_SCOPE`), run zero-secret Split-Flow login:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json --domain assets,market,smart,filings [--server https://cuebook.xyz]
     ```
     Show **only** `verificationUrl` and `userCode` to the user (mentioning stablecoin Pro monthly/quarterly/annual checkout on `/cli/auth` if `SUBSCRIPTION_REQUIRED`). Once the user confirms browser approval, run `PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server https://cuebook.xyz]`.
4. Check `PATH="$HOME/.local/bin:$PATH" cbk schema assets --json [--server https://cuebook.xyz]` if any parameter detail is needed.

## 2. Three-Stage Dispersion Workflow

Redirect multi-node graph and quote payloads to `/tmp/cbk-chain-*.json` and filter with `jq` or `node -e`.

### Stage 1: Expand the Verified 10-K Value Chain (`pure` / `meaningful`)
Resolve the anchor asset and pull its filing-backed relationship graph:
```bash
PATH="$HOME/.local/bin:$PATH" cbk assets profile <ANCHOR_TICKER> --json > /tmp/cbk-chain-anchor.json
PATH="$HOME/.local/bin:$PATH" cbk assets chain <ANCHOR_TICKER> --limit 20 --json > /tmp/cbk-chain-graph.json
```
- Classify nodes by relationship role (`supplier`, `customer`, `competitor`, or partner) and **exposure purity**: prioritize `pure` and `meaningful` revenue-linked peers while discarding conglomerates where the anchor theme is an immaterial rounding error.
- Never invent unverified theme cousins; every candidate must trace back to `cbk assets chain` or an explicit `cbk filings scan` disclosure.

### Stage 2: Measure Price Dispersion, Capital Flow & Institutional Sponsorship
Batch real-time quotes (up to 20 tickers per call) across the anchor and filtered `pure` / `meaningful` second-order peers, then inspect flow and 13F sponsorship on the top laggards:
```bash
# Batch real-time quotes to measure anchor-vs-peer return dispersion
PATH="$HOME/.local/bin:$PATH" cbk market quote <ANCHOR_TICKER> <PEER_1> <PEER_2> <PEER_3> --json > /tmp/cbk-chain-quotes.json

# Deep-check capital flow, technicals, and 13F institutional holders for top candidates
PATH="$HOME/.local/bin:$PATH" cbk market flow <PEER_1> --json > /tmp/cbk-chain-flow-1.json
PATH="$HOME/.local/bin:$PATH" cbk smart holders <PEER_1> --limit 10 --json > /tmp/cbk-chain-holders-1.json
```
Optionally run `cbk market technicals <PEER_1> --json` or `cbk filings scan <PEER_1> --kw "<anchor_name>" --forms 10-K 10-Q --limit 3 --json` to verify contract pass-through, backlog timing, or bottleneck pricing power.

### Stage 3: Deliver the Second-Order Dispersion Matrix
Follow [Dispersion Screening Guide](references/dispersion-screening-guide.md) to rank candidates clearly:
1. **Anchor Impulse Summary**: What moved `<ANCHOR_TICKER>` (price/session change, volume, fundamental driver) with `meta.asOf` and `citations`.
2. **Ranked Second-Order Dispersion Table**: Columns for Peer Ticker, 10-K Role (`supplier` / `customer` / `competitor`), Exposure Purity (`pure` / `meaningful`), Return Gap vs Anchor (`cbk market quote`), Capital Flow Signal (`cbk market flow`), 13F Sponsorship (`cbk smart holders`), and `citations`.
3. ** Fundamental Lag vs Catch-Up Filter**: Distinguish genuine catch-up candidates (strong 10-K linkage + constructive flow/13F + temporary attention lag) from justified laggards (share loss, customer insourcing, or balance-sheet stress).

Chain Dispersion is strictly **read-only**. Never create watch rules unless the user explicitly asks; if requested, preview with `cbk watch compile` first and enforce the `exit 10` (`--yes`) confirmation gate without auto-retrying writes.
