# Cuebook on OpenClaw

**Surface:** One Codex-compatible bundle (`plugins/runtime/cuebook/`) exposing five Agent Skills powered by the Cuebook CLI (`cbk`).

**Package status:** `plugins/runtime/cuebook/` ships Codex and Claude manifests, `distribution-channel-v1.json`, OpenCLI contract metadata, and five self-contained Skills with zero legacy `.mcp.json` descriptors.

**Live status:** Bundle inventory validated locally; end-to-end host qualification follows the shared live verification gate.

## Install the compatible bundle

Install Cuebook from the repository marketplace:

```bash
openclaw plugins marketplace list cuebook-public/cuebook-skills
openclaw plugins install cuebook \
  --marketplace cuebook-public/cuebook-skills
openclaw plugins inspect cuebook --json
openclaw skills list --json
```

The marketplace entry resolves to `./plugins/runtime/cuebook` and exposes exactly five Cuebook Skills: `query-cuebook`, `variant-hunter`, `chain-dispersion`, `morning-desk-brief`, and `portfolio-watch`.

For a local checkout review:

```bash
git clone https://github.com/cuebook-public/cuebook-skills.git
openclaw plugins install ./cuebook-skills/plugins/runtime/cuebook
openclaw plugins inspect cuebook --json
openclaw skills list --json
```

Restart the gateway after installing or updating:

```bash
openclaw gateway restart
```

## CLI readiness and Split-Flow login

OpenClaw does not need `openclaw mcp set cuebook`. All five Skills execute `cbk` directly:

1. Check `PATH="$HOME/.local/bin:$PATH" cbk --version` (`>= 0.3.0`).
2. If absent or `< 0.3.0`, present the official channel installer and wait for **one explicit user confirmation** before executing:
   ```bash
   curl -fsSL https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh | sh
   ```
3. Bind this channel's server origin consistently across `whoami`, `--no-wait`, and `--complete`:
   ```bash
   export CUEBOOK_SERVER_URL="https://cuebook.app"
   PATH="$HOME/.local/bin:$PATH" cbk whoami --server https://cuebook.app --json
   ```
4. On `exit 2` (`CLI_AUTH_REQUIRED`), run `cbk auth login --no-wait --server https://cuebook.app --json`, display **only** `verificationUrl` (`https://cuebook.app/cli/auth`) and `userCode` to the user, wait for browser confirmation, and complete with `cbk auth login --complete --server https://cuebook.app --json`. If `whoami` exits `0` with `data.accessTier === "none"` (`SUBSCRIPTION_REQUIRED`), skip `auth login` and direct the user to `https://cuebook.app/cli/auth` to subscribe with USDC/USDT stablecoins.

## Update

```bash
openclaw plugins update cuebook --dry-run
openclaw plugins update cuebook
openclaw plugins inspect cuebook --json
openclaw gateway restart
```

For a local-path install, update the Git checkout and rerun `openclaw plugins install ./cuebook-skills/plugins/runtime/cuebook --force` followed by `openclaw gateway restart`.

## Verification

Maintainers run the shared [live verification gate](../INSTALL.md#live-verification-gate) after rollout.
