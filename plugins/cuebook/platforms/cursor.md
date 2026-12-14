# Cuebook on Cursor

**Surface:** Five self-contained Agent Skills plus local Cuebook CLI (`cbk`) shell execution in Cursor editor and Cursor CLI.

**Package status:** Portable Skill bundles and embedded channel manifests are validated for static inspection.

**Live status:** OpenCLI Skill discovery and Split-Flow login are ready for host verification under the shared live verification gate.

## Install the five Skills

Copy the generated bundles from the repository root (`skills/`), never the authoring directory:

```text
skills/query-cuebook/
skills/variant-hunter/
skills/chain-dispersion/
skills/morning-desk-brief/
skills/portfolio-watch/
```

Place those five directories into `.agents/skills/` (project or user level) and start a new Cursor session. Do not add any `.cursor/mcp.json` entry for Cuebook; the retired `/mcp` connector has been replaced by `cbk`.

## Install and authenticate `cbk`

Each Skill bundle carries `assets/plugin/distribution-channel-v1.json`. When `cbk` (`>= 0.3.0`) is not yet installed, ask the user for one explicit confirmation before running this channel's official installer:

```bash
curl -fsSL https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh | sh
PATH="$HOME/.local/bin:$PATH" cbk --version
```

Pin `CUEBOOK_SERVER_URL` or pass `--server` for this channel's origin so `pending-auth.json` and `credentials.json` stay in the same server bucket:

```bash
export CUEBOOK_SERVER_URL="https://cuebook.app"
PATH="$HOME/.local/bin:$PATH" cbk whoami --server https://cuebook.app --json
```

- On `exit 2` (`CLI_AUTH_REQUIRED`), run zero-secret Split-Flow login against the same server origin:
  ```bash
  PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --server https://cuebook.app --json
  # Present ONLY verificationUrl (https://cuebook.app/cli/auth) and userCode; after user confirms:
  PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --server https://cuebook.app --json
  ```
- If `whoami` exits `0` with `data.accessTier === "none"` (or a command returns `SUBSCRIPTION_REQUIRED`), skip `auth login` and direct the user to `https://cuebook.app/cli/auth` to activate Pro membership with USDC/USDT stablecoins, then re-run `cbk whoami --server https://cuebook.app --json`.

## Verification

After setup, run the shared [live verification gate](../INSTALL.md#live-verification-gate). Confirm that exactly five Cuebook Skills are discoverable and verify one citation-backed read-only `cbk` query.
