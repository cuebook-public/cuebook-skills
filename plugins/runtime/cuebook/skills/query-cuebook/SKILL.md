---
name: query-cuebook
description: Core Cuebook OpenCLI entrypoint for real-time market quotes, candles, technicals, asset profiles, 10-K value chains, SEC EDGAR scans, 13F/Form 4 smart money, KOL track records, Polymarket odds, personal watchlists, and confirmation-gated watch rules via cbk. Enforces channel-aware readiness checks, user-confirmed CLI installation, zero-secret split-flow device login, dynamic schema lookup, /tmp JSON redirection for large payloads, and exit-10 write confirmation.
license: Proprietary. Cuebook official Agent Skill; see the repository README for terms.
compatibility: Requires POSIX shell, curl, and Node.js 20+ to run the thin zero-dependency Cuebook CLI (cbk >= 0.2.0). Never installs cbk, approves browser auth, or executes write commands without explicit user confirmation.
---

# Query Cuebook (OpenCLI Core Entrypoint)

Provide structured, citation-backed financial intelligence through the thin dynamic Cuebook CLI (`cbk`). Keep CLI mechanics concise in user-facing prose while strictly enforcing installation consent, zero-secret authentication, channel isolation, and write confirmation gates.

## 1. Channel & Runtime Contract

Before running any command, read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json`:

- `channel`: `"production"` (`https://cuebook.app`) or `"development"` (`https://cuebook.xyz`).
- `install_script_url`: official `install.sh` endpoint for the active channel (`https://cuebook.app/cli/install.sh` or `https://cuebook.xyz/cli/install.sh`).
- **PATH prefix**: Always invoke `cbk` as `PATH="$HOME/.local/bin:$PATH" cbk ...` so default `~/.local/bin/cbk` installations resolve reliably in non-login agent shells.
- **Development server flag**: Whenever `channel === "development"`, append `--server https://cuebook.xyz` to **every** `cbk` command (`whoami`, `auth login`, `schema`, and all domain commands). Never mix tokens or verification URLs across `cuebook.app` and `cuebook.xyz`.

## 2. Mandatory Readiness Check

Run this sequence before executing domain queries in a new session:

1. **Version check (`>= 0.2.0`)**:
   ```bash
   PATH="$HOME/.local/bin:$PATH" cbk --version
   ```
   - If `cbk` is missing or its version is `< 0.2.0`, **STOP and NEVER auto-install silently**.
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
   PATH="$HOME/.local/bin:$PATH" cbk whoami --json --server https://cuebook.xyz
   ```
   - If `whoami` succeeds (`exit 0`) and `accessTier` is `"allowlist"` or `"pro_membership"`, proceed directly to the user's query.

3. **Zero-secret Split-Flow login (`exit 2` / `CLI_AUTH_REQUIRED`)**:
   - When `whoami` or a command exits with code `2` (`CLI_AUTH_REQUIRED`, `ACCESS_TOKEN_EXPIRED`, or `REFRESH_TOKEN_REUSED`), start a non-blocking device authorization request (default `--domain all`, or pass least-privilege `--domain <domains>` / `--scope <scopes>`):
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json [--domain <domains>] [--server https://cuebook.xyz]
     ```
   - Share **only** `verificationUrl` and the 8-character `userCode` with the user. **Never** echo, log, or persist `deviceCode`, `cbk_at_*`, `cbk_rt_*`, or `cbk_pat_*` secrets in chat or workspace files.
   - Tell the user to open `verificationUrl`, enter `userCode`, review the requested domain scopes, and approve. Mention that if their account needs Pro access (`SUBSCRIPTION_REQUIRED` or `accessTier: "none"`), they can subscribe on that same `/cli/auth` page with stablecoins (USDC/USDT, monthly/quarterly/annual) and unlock CLI access immediately.
   - Wait for the user to reply that browser approval is complete, then finalize once:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server https://cuebook.xyz]
     ```
   - If a call returns `INSUFFICIENT_SCOPE`, inspect `missingScopes` and run `cbk auth login --no-wait --scope <missing> --json` followed by user approval and `--complete`.
   - Do **not** trigger `auth login` for transient DNS, TLS, proxy, timeout, or `5xx` errors (`exit 1`).

## 3. Dynamic Schema Discovery & Context Discipline

The Go OpenCLI gateway is the single source of truth for methods, flags, and scopes. See [OpenCLI Command Reference](references/opencli-command-reference.md) for the baseline 10 domains, 11 `CLI_SCOPES`, and 33 catalog methods.

- **Inspect live parameter schemas on demand**:
  ```bash
  PATH="$HOME/.local/bin:$PATH" cbk schema --json [--server https://cuebook.xyz]
  PATH="$HOME/.local/bin:$PATH" cbk schema filings --json [--server https://cuebook.xyz]
  ```
  Use `cbk schema [domain]` whenever a flag name, default limit, positional argument, or `requiredScopes` list is uncertain. Never guess flags.
- **Redirect large JSON outputs to `/tmp/*.json`**:
  Multi-bar candles, 10-K value chains, SEC EDGAR text scans, and composite dossiers can be large. Redirect stdout to `/tmp/` and slice what you need with `jq` or `node -e` instead of dumping raw JSON into context:
  ```bash
  PATH="$HOME/.local/bin:$PATH" cbk pack +ticker NVDA --json > /tmp/cbk-nvda-pack.json
  jq '{asOf: .meta.asOf, citations: (.citations | length), summary: .data}' /tmp/cbk-nvda-pack.json
  ```

## 4. Domain Routing Guide

Choose the smallest command set that answers the user's question:

- **Quotes, candles, technicals, capital flow, market pulse (`market:read`)**:
  `cbk market quote NVDA BTC --json`, `cbk market candles NVDA --interval 1d --limit 60 --json`, `cbk market technicals NVDA --json`, `cbk market flow NVDA --json`, `cbk market overview --json`.
- **Asset resolution, fundamentals, 10-K value chains (`assets:read`)**:
  `cbk assets search "<query>" --json` (bind exact symbol matches; never silently substitute a fuzzy proxy), `cbk assets profile NVDA --json`, `cbk assets chain NVDA --limit 20 --json`.
- **Announcements, SEC EDGAR full-text scan, risk diffs (`filings:read`)**:
  `cbk filings list NVDA --kind 8-K --limit 10 --json`, `cbk filings scan NVDA --kw "export controls" --forms 10-K 10-Q 8-K --limit 5 --json`, `cbk filings risk-diff NVDA --json`.
- **13F institutions, non-plan Form 4 insiders, Congress, person wealth (`smart:read`)**:
  `cbk smart holders NVDA --json`, `cbk smart insiders NVDA --non-plan-only --json`, `cbk smart congress --sym NVDA --json`, `cbk smart person "Jensen Huang" --json`.
- **KOL bull/bear stances, reversals, settled win rates (`kol:read`)**:
  `cbk kol stances NVDA --json`, `cbk kol shifts --sym NVDA --json`, `cbk kol profile <handle> --json`.
- **Hot events, Cue cards, web viewpoints, Polymarket odds (`scout:read`)**:
  `cbk scout hot --json`, `cbk scout cues --sym NVDA --json`, `cbk scout web "Fed rate path" --json`, `cbk scout odds "Fed cut" --json`.
- **Upcoming catalysts & macro prints (`calendar:read`)**:
  `cbk calendar upcoming --tickers NVDA TSM --days 14 --json`, `cbk calendar macro --days 14 --json`.
- **One-shot research packs (`pack:read`)**:
  `cbk pack +ticker NVDA --json`, `cbk pack +story "HBM3E supply" --json`, `cbk pack +variant "<thesis>" --tickers NVDA MU --json`.
- **Personal watchlist & saved Cues (`me:read`)**:
  `cbk me watchlist --limit 50 --json`, `cbk me cues --limit 20 --json`.

For specialized multi-step institutional workflows, prefer the dedicated sibling Skills when appropriate: `variant-hunter` (consensus vs primary-fact variant notes), `chain-dispersion` (10-K supply-chain laggard screening), and `morning-desk-brief` (pre-market watchlist and catalyst brief).

## 5. High-Risk Write Gate (`exit 10` / `--yes`)

Only two commands mutate server state: `cbk watch create` and `cbk watch stop` (`risk: "high-risk-write"`, scope `watch:write`).

1. Always preview watch logic first with read-only `cbk watch compile "<condition>" --sym <TICKER> --json` or `cbk watch list --json`.
2. Calling `cbk watch create` or `cbk watch stop` without `--yes` exits locally with **code `10`** (`error.type: "confirmation_required"`, `error.code: "CONFIRMATION_REQUIRED"`).
3. Whenever `exit 10` occurs (or before any watch write), present the exact symbol, trigger condition, or `todoId` to the user and obtain explicit confirmation.
4. Only after user confirmation, execute the command **once** with `--yes`.
5. **Ironclad non-retry rule**: If any non-`read` write request fails with `401`, timeout, or transport error after being sent, **NEVER** auto-refresh and re-send the write command; inspect state with read-only `cbk watch list --json` and report to the user.

## 6. Evidence & Citation Standards

- Ground every numeric claim, filing excerpt, insider trade, and event date in the `citations` array (`sourceId`, `sourceType`, `occurredAtUtc`, `tradingDateEt`, `sourceUrl`) and `meta.asOf` timestamp returned by `cbk`.
- Preserve `warnings` honestly when upstream data is partial or delayed; never fabricate missing metrics or prices.
