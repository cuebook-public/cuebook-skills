# Cuebook on Cursor

**Surface:** Four self-contained Agent Skills plus local Cuebook CLI (`cbk`) shell execution in Cursor editor and Cursor CLI.

**Package status:** Portable Skill bundles and embedded channel manifests are validated for static inspection.

**Live status:** OpenCLI Skill discovery and Split-Flow login are ready for host verification under the shared live verification gate.

## Install the four Skills

Copy the generated bundles from the repository root (`skills/`), never the authoring directory:

```text
skills/query-cuebook/
skills/variant-hunter/
skills/chain-dispersion/
skills/morning-desk-brief/
```

Place those four directories into `.agents/skills/` (project or user level) and start a new Cursor session. Do not add any `.cursor/mcp.json` entry for Cuebook; the retired `/mcp` connector has been replaced by `cbk`.

## Install and authenticate `cbk`

Each Skill bundle carries `assets/plugin/distribution-channel-v1.json`. When `cbk` (`>= 0.2.0`) is not yet installed, ask the user for one explicit confirmation before running this channel's official installer:

```bash
curl -fsSL https://cuebook.app/cli/install.sh | sh
PATH="$HOME/.local/bin:$PATH" cbk --version
```

Check authentication with `PATH="$HOME/.local/bin:$PATH" cbk whoami --json` (append `--server https://cuebook.xyz` when using the `development` channel). On `exit 2` (`CLI_AUTH_REQUIRED`), run zero-secret Split-Flow login:

```bash
PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json
```

Present **only** `verificationUrl` (`https://cuebook.app/cli/auth`) and `userCode` for the user to approve scopes (and activate Pro with USDC/USDT stablecoins if needed), then finalize with `PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json`.

## Verification

After setup, run the shared [live verification gate](../INSTALL.md#live-verification-gate). Confirm that exactly four Cuebook Skills are discoverable and verify one citation-backed `cbk` read without executing unconfirmed write commands.
