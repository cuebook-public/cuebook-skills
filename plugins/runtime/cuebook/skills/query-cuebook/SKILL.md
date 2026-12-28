---
name: query-cuebook
description: Core Cuebook OpenCLI entrypoint for querying sourced financial, market, options, derivatives, short-interest, ETF, fundamental, private-company, filing, transcript, on-chain, smart-money, sentiment, opportunity, macro-nowcast, calendar, and monitoring intelligence via cbk. Discovers all live domains, commands, parameters, scopes, and write-confirmation gates dynamically from /api/v1/cli/catalog (via cbk schema) while enforcing channel-aware readiness checks, user-confirmed CLI installation, zero-secret split-flow device login, /tmp JSON redirection, and exit 10 confirmation gates.
license: MIT. See LICENSE in the repository root.
compatibility: Requires POSIX shell, curl, and Node.js 20+ to run the thin zero-dependency Cuebook CLI (cbk >= 0.3.0). Discovers all live commands, scopes, parameters, and risk levels dynamically from GET /api/v1/cli/catalog (cbk schema --json); never installs cbk, approves browser auth, or passes --yes without explicit user confirmation.
---

# Query Cuebook (OpenCLI Core Entrypoint)

Provide structured, citation-backed financial intelligence through the thin dynamic Cuebook CLI (`cbk`). Do not hardcode CLI domains, subcommands, scopes, or flags in agent memory—treat the live server catalog at `GET /api/v1/cli/catalog` as the single source of truth for all available capabilities while strictly enforcing installation consent, zero-secret authentication, `exit 10` write confirmation, and channel bucket alignment.

## 1. Channel & Server Bucket Contract

Before running any command, read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json`:

- `channel`: `"production"` (`https://cuebook.app`) or `"development"` (`<web_origin>`).
- `install_script_url`: official `install.sh` endpoint (`https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh`).
- **PATH prefix**: Always invoke `cbk` as `PATH="$HOME/.local/bin:$PATH" cbk ...` so default `~/.local/bin/cbk` installations resolve reliably in non-login agent shells.
- **Development server bucket (`--server` / `CUEBOOK_SERVER_URL`)**: `cbk` buckets `pending-auth.json`, `credentials.json`, and its local catalog cache by `serverOrigin`. Whenever `channel === "development"`, export `CUEBOOK_SERVER_URL="<web_origin>"` or append `--server <web_origin>` to **every** `cbk` command (`whoami`, `auth login --no-wait`, `auth login --complete`, `schema`, `tools list`, and all domain commands). Never mix `cuebook.app` and `<web_origin>` across `--no-wait` and `--complete` (which would hit the wrong bucket and fail with `NO_PENDING_AUTH`).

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
   - **Ready**: If `whoami` exits `0` and `data.accessTier` is `"allowlist"` or `"pro_membership"`, proceed directly to live catalog discovery and execution.

3. **Branch A — Not logged in (`exit 2`: `CLI_AUTH_REQUIRED` / `ACCESS_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED`)**:
   - Start a zero-secret non-blocking Split-Flow device authorization request (default `--domain all`, or least-privilege `--domain <d1,d2>` / `--scope <s1,s2>` discovered from `/api/v1/cli/catalog`):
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
   - On `exit 2` with `reason === "INSUFFICIENT_SCOPE"`, inspect `missingScopes` (or the method's `requiredScopes` from `/api/v1/cli/catalog`) and run:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --scope <s1,s2> --json [--server <web_origin>]
     # After user browser approval:
     PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server <web_origin>]
     ```
   - Do **not** trigger `auth login` for transient DNS, TLS, proxy, timeout, or `5xx` errors (`exit 1`).

## 3. Dynamic Capability Discovery via `/api/v1/cli/catalog`

All live Cuebook CLI domains, commands, arguments, flags, scopes, risk levels, and examples are published dynamically by the server at **`GET <web_origin>/api/v1/cli/catalog`** (public, unauthenticated, ETag-revalidated, and versioned via `X-Cuebook-Schema-Version`). Always discover live methods from the catalog instead of relying on static command lists.

- **Discover via `cbk` (recommended; revalidates `/api/v1/cli/catalog` via `If-None-Match` ETag)**:
  ```bash
  # List schemaVersion, serviceVersion, all live domains, and full method specs:
  PATH="$HOME/.local/bin:$PATH" cbk schema --json [--server <web_origin>]

  # Inspect all methods in a single domain:
  PATH="$HOME/.local/bin:$PATH" cbk schema <domain> --json [--server <web_origin>]

  # Inspect one method's exact params, risk, requiredScopes, and examples:
  PATH="$HOME/.local/bin:$PATH" cbk schema <domain> <action> --json [--server <web_origin>]
  PATH="$HOME/.local/bin:$PATH" cbk schema <method_id> --json [--server <web_origin>]

  # Compact summary table/JSON of available tools:
  PATH="$HOME/.local/bin:$PATH" cbk tools list --json [--server <web_origin>]
  ```
- **Direct public catalog fetch (works even before login or when diagnosing schema changes)**:
  ```bash
  curl -fsSL <web_origin>/api/v1/cli/catalog > /tmp/cbk-catalog.json
  jq '{schemaVersion, serviceVersion, count: (.methods | length), domains: ([.methods[].domain] | unique)}' /tmp/cbk-catalog.json
  ```
- **How to read each `methods[]` entry from `/api/v1/cli/catalog`**:
  - `id`, `domain`, `action`, `shortcut`, `summary`: invoke as `cbk <domain> <action> ... --json` (when `shortcut: true`, `+<action>` shorthand such as `cbk <domain> +<action>` is also supported).
  - `risk`: `"read"` for read-only queries; any other value (`"write"`, `"high-risk-write"`) triggers the `exit 10` confirmation gate.
  - `requiredScopes`: exact scopes required by the method; use these if `INSUFFICIENT_SCOPE` occurs.
  - `params[]`: authoritative schema (`name`, `flag`, `positional`, `variadic`, `required`, `type`, `default`, `description`) and `examples[]`.
- **Generic argument syntax & context discipline**:
  - **Positional variadic vs named `string_array` flags**: pass `positional: true, variadic: true` arguments separated by spaces; pass named `type: "string_array"` flags as **comma-separated values with no spaces** (e.g., `--<flag> val1,val2`), strictly following each parameter's `params[]` definition in `/api/v1/cli/catalog`.
  - **Redirect large JSON payloads to `/tmp/*.json`**:
    ```bash
    PATH="$HOME/.local/bin:$PATH" cbk <domain> <action> ... --json [--server <web_origin>] > /tmp/cbk-result.json
    jq '{asOf: .meta.asOf, citations: (.citations | length), data: .data}' /tmp/cbk-result.json
    ```
  - **Never guess or fabricate commands**: if a command fails due to unknown method, parameter mismatch, or `UNSUPPORTED_ASSET_CLASS`, re-check its live spec in `cbk schema <domain> --json` or `/api/v1/cli/catalog` and follow the server contract.

For specialized institutional workflows, route to sibling Skills when appropriate: `variant-hunter`, `chain-dispersion`, `morning-desk-brief`, or `portfolio-watch` (recurring checks on the user's own holdings).

## 4. Read-Only Default & `exit 10` Write Confirmation Boundary

- Prefer **read-only** methods (`risk: "read"`) by default.
- Any method in `/api/v1/cli/catalog` whose `risk` is not `"read"` (such as `"write"` or `"high-risk-write"`) is protected by a server-side confirmation gate: invoking it without `--yes` returns `412 CONFIRMATION_REQUIRED` / CLI **`exit 10`**.
- Before executing any non-read method, inspect its live spec via `cbk schema <domain> <action> --json` (or allow the `exit 10` preview first), present the exact target and parameters to the user, and pass `--yes` **only after explicit user confirmation**.

## 5. Evidence & Citation Standards

- Ground every numeric claim, filing disclosure, ownership/flow print, and event date in the `citations` array (`sourceId`, `sourceType`, `occurredAtUtc`, `tradingDateEt`, `sourceUrl`) and `meta.asOf` timestamp returned by `cbk`.
- Preserve `warnings` honestly when upstream data is partial or delayed; never fabricate missing metrics, fields, or prices.
