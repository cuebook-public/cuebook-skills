# Install Cuebook with an AI agent

This is Cuebook's canonical, host-neutral installation entrypoint for the thin
dynamic Cuebook OpenCLI (`cbk`) and its five official Agent Skills. Read this
file before installing Skills, invoking `install.sh`, or starting Split-Flow
device authorization. The Git branch containing this file selects the Cuebook
distribution channel (`main` -> `production`, `dev` -> `development`). That
branch belongs to this installation URL; it is not an instruction to inspect,
switch, or modify the Git branch of the user's current project or any unrelated
local checkout.

## Ordinary user quick path

1. Read the [distribution manifest](distribution-channel-v1.json) from this
   same branch. Its `web_origin`, `install_script_url`, and `skills_base_url`
   are the sole endpoints for this channel. Because `cbk` buckets both
   `pending-auth.json` and `credentials.json` by `serverOrigin`, when
   `channel === "development"` you must export
   `CUEBOOK_SERVER_URL="<web_origin>"` or pass
   `--server <web_origin>` (read from `distribution-channel-v1.json`) on
   **every** `cbk` command (including both `auth login --no-wait` and
   `auth login --complete`). Never mix tokens or verification URLs across
   different `web_origin` buckets.
2. Identify the current host and open the most specific guide in the table
   below. Use the generic Agent Skills guide only when no named host matches.
3. Before changing anything, inspect whether the Cuebook Plugin or Skills are
   already installed. If installed from this same official source, use the
   host-native update path once. If installed from another source, explain the
   one-time migration and obtain explicit user confirmation before replacing it.
   On Plugin hosts, the resolved inventory must contain **exactly five public
   Skills** (`query-cuebook`, `variant-hunter`, `chain-dispersion`,
   `morning-desk-brief`, `portfolio-watch`) and no legacy `.mcp.json` connector. If the current
   version exposes any other count, report `package_inventory_defect` and stop.
4. Verify the Cuebook CLI binary (`cbk >= 0.3.0`):
   ```bash
   PATH="$HOME/.local/bin:$PATH" cbk --version
   ```
   If `cbk` is missing or older than `0.3.0`, **never auto-install silently**.
   Show the user the official command `curl -fsSL <install_script_url> | sh`
   from `distribution-channel-v1.json` and wait for **explicit user
   confirmation** before running it once.
5. Check authentication and subscription status via:
   ```bash
   PATH="$HOME/.local/bin:$PATH" cbk whoami --json [--server <web_origin>]
   ```
   - **Not logged in (`exit 2`: `CLI_AUTH_REQUIRED`)**: Run zero-secret
     Split-Flow login with the exact same `--server` flag on both steps:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json [--server <web_origin>]
     ```
     Present **only** `verificationUrl` and `userCode` once. Browser approval
     belongs to the user: wait for them to approve scopes, never approve on
     their behalf, and finalize with:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server <web_origin>]
     ```
   - **Logged in, subscription needed (`whoami` exits `0` with `data.accessTier === "none"`, or `SUBSCRIPTION_REQUIRED`)**:
     Do **not** re-run `cbk auth login`. Direct the user to `<web_origin>/cli/auth`
     to activate Pro monthly/quarterly/annual membership with USDC/USDT
     stablecoins, then re-verify `cbk whoami --json [--server <web_origin>]`.
6. Finish with one smallest useful read (`cbk schema --json [--server <web_origin>]`
   or the user's requested read) and return a citation-linked answer. All
   catalog methods declare their `risk` level live via `/api/v1/cli/catalog`;
   read-only queries (`risk: "read"`) are the default, while any non-read
   method requires `exit 10` explicit user confirmation (`--yes`).

If this file, the distribution manifest, or the selected host guide cannot be
read, stop and report which document is unavailable. Classify TLS, DNS, proxy,
socket, or timeout failures as network transport issues rather than package or
authentication defects.

## Choose the current platform

| Host | Installation route | Guide |
| --- | --- | --- |
| Codex app or Codex CLI | Cuebook Plugin: five Agent Skills + `cbk` CLI | [Codex](platforms/codex.md) |
| Claude Code | Native Claude Code marketplace Plugin: five Agent Skills + `cbk` CLI | [Claude Code](platforms/claude-code.md) |
| Cursor editor or Cursor CLI | Five self-contained Agent Skill bundles + `cbk` CLI | [Cursor](platforms/cursor.md) |
| Hermes Agent | Five verified well-known Skill bundles + `cbk` CLI | [Hermes](platforms/hermes.md) |
| OpenClaw | Compatible Cuebook bundle + `cbk` CLI | [OpenClaw](platforms/openclaw.md) |
| Another Agent Skills host | Five built Agent Skill bundles + `cbk` CLI | [Generic Agent Skills](platforms/generic-agent-skills.md) |

The [platform matrix](platforms/README.md) records capability boundaries,
verification evidence, and the adapter contract for every supported host.

## Layer and security rules

- Do not register any legacy `/mcp` remote server; Cuebook OpenCLI executes
  exclusively through `PATH="$HOME/.local/bin:$PATH" cbk ...`.
- Install only the five generated public bundles (`skills/` or
  `plugins/runtime/cuebook/`), never raw authoring sources manually.
- Credentials (`cbk_at_*`, `cbk_rt_*`, `cbk_pat_*`) stay in `cbk`'s `0600`
  credential store (`~/.config/cuebook/`), never in workspace files, chat
  transcripts, or Git commits.
- All catalog methods declare their `risk` level live via `/api/v1/cli/catalog`;
  read-only queries (`risk: "read"`) are the default, and any non-read method
  aborts with `exit 10` (`CONFIRMATION_REQUIRED`) unless `--yes` is supplied
  after explicit user confirmation; never invoke fabricated EDGAR scan commands.

## Live verification gate (maintainers only)

This gate is for Cuebook maintainers validating a release or updating a host's
live status—not part of an ordinary user install:

1. Install or refresh the host package once and confirm exactly five public
   Skills load (`query-cuebook`, `variant-hunter`, `chain-dispersion`,
   `morning-desk-brief`, `portfolio-watch`) with zero `.mcp.json` descriptors.
2. Confirm `PATH="$HOME/.local/bin:$PATH" cbk --version` reports `>= 0.3.0`
   after explicit user confirmation of `install.sh`.
3. Exercise Split-Flow login (`cbk auth login --no-wait --json` -> browser
   approval -> `cbk auth login --complete --json` on the matching `--server`
   origin) and verify `cbk whoami --json` reports active scopes and `allowlist`
   or `pro_membership` access.
4. Run `cbk schema --json` (backed by `GET /api/v1/cli/catalog`) and one
   citation-backed read via `query-cuebook`, confirming the live catalog
   resolves `schemaVersion`, domains, methods, params, scopes, and risk levels.
5. Exercise the host-native update path once and confirm credentials persist
   without silent reauthentication.

## Extend to another host

Add a host adapter only when it supports Agent Skills plus local shell execution
for `cbk` and follows the
[platform adapter contract](platforms/README.md#host-adapter-contract). Add one
English `platforms/<host>.md` guide, register it in `platforms/README.md` and
this routing table, and link back to `[live verification gate](../INSTALL.md#live-verification-gate)`.
