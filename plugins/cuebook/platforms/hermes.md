# Cuebook on Hermes Agent

**Surface:** Five verified well-known Agent Skill bundles plus the thin dynamic Cuebook CLI (`cbk`).

**Package status:** `skills/index.json` enumerates all five self-contained Skill bundles with deterministic `content_sha256` digests, and `plugins/hermes/install_cuebook_skills.py` verifies Hermes Hub provenance without any legacy MCP or OAuth bridge plugin.

**Live status:** Well-known Skill installer and SHA-256 verification suite pass locally; end-to-end Split-Flow qualification follows the shared live verification gate.

## Install the five Skills from the pinned official checkout

Prepare the official Cuebook Skills checkout for this distribution channel:

```bash
set -eu
cuebook_skills_checkout="${HOME}/.hermes/plugin-sources/cuebook-skills-main"
cuebook_skills_remote="https://github.com/cuebook-public/cuebook-skills.git"
cuebook_skills_branch="main"
mkdir -p "${HOME}/.hermes/plugin-sources"
if [ -e "${cuebook_skills_checkout}" ]; then
  if [ -L "${cuebook_skills_checkout}" ] \
    || [ ! -d "${cuebook_skills_checkout}/.git" ] \
    || [ "$(git -C "${cuebook_skills_checkout}" remote get-url origin)" != "${cuebook_skills_remote}" ] \
    || [ "$(git -C "${cuebook_skills_checkout}" branch --show-current)" != "${cuebook_skills_branch}" ] \
    || [ -n "$(git -C "${cuebook_skills_checkout}" status --porcelain)" ]; then
    printf '%s\n' 'Existing Cuebook checkout does not match the clean official distribution branch.' >&2
    exit 1
  fi
  git -C "${cuebook_skills_checkout}" pull --ff-only origin "${cuebook_skills_branch}"
else
  git clone --depth 1 --branch "${cuebook_skills_branch}" \
    "${cuebook_skills_remote}" "${cuebook_skills_checkout}"
fi
if [ "$(git -C "${cuebook_skills_checkout}" rev-parse HEAD)" \
  != "$(git -C "${cuebook_skills_checkout}" rev-parse "origin/${cuebook_skills_branch}")" ]; then
  printf '%s\n' 'Cuebook checkout does not exactly match the official distribution branch.' >&2
  exit 1
fi
```

Run the verified well-known installer with Hermes' virtual-environment Python:

```bash
"${HOME}/.hermes/hermes-agent/venv/bin/python" \
  "${HOME}/.hermes/plugin-sources/cuebook-skills-main/plugins/hermes/install_cuebook_skills.py"
```

The installer validates `https://cuebook.app/.well-known/skills` against the local `skills/index.json`, installs `query-cuebook`, `variant-hunter`, `chain-dispersion`, `morning-desk-brief`, and `portfolio-watch` via `source_id="well-known"` and `force=False`, and checks SAFE scan verdicts plus SHA-256 digests.

When switching between Cuebook's two official channels after explicit user confirmation, pass `--migrate-official-channel`:

```bash
"${HOME}/.hermes/hermes-agent/venv/bin/python" \
  "${HOME}/.hermes/plugin-sources/cuebook-skills-main/plugins/hermes/install_cuebook_skills.py" \
  --migrate-official-channel
```

Verify the installed Hub inventory:

```bash
hermes skills list --source hub
```

## Install `cbk` and complete Split-Flow login

No `mcp_servers` entry or Dashboard OAuth bridge is needed. Instead:

1. Check `PATH="$HOME/.local/bin:$PATH" cbk --version` (`>= 0.3.0`).
2. If `cbk` is missing or `< 0.3.0`, present the official installer command and obtain **one explicit user confirmation** before running it:
   ```bash
   curl -fsSL https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh | sh
   ```
3. Bind this channel's server origin consistently so `pending-auth.json` and `credentials.json` resolve in the same bucket:
   ```bash
   export CUEBOOK_SERVER_URL="https://cuebook.app"
   PATH="$HOME/.local/bin:$PATH" cbk whoami --server https://cuebook.app --json
   ```
4. On `exit 2` (`CLI_AUTH_REQUIRED`), start Split-Flow device login:
   ```bash
   PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --server https://cuebook.app --json
   ```
   Send **only** `verificationUrl` (`https://cuebook.app/cli/auth`) and `userCode` to the user in chat or Telegram. Once the user confirms approval, finalize with:
   ```bash
   PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --server https://cuebook.app --json
   ```
   If `whoami` already succeeded with `data.accessTier === "none"` (`SUBSCRIPTION_REQUIRED`), skip `auth login` and direct the user to `https://cuebook.app/cli/auth` to activate Pro membership with USDC/USDT stablecoins.

## Update

Rerun the checkout fast-forward block above, then update all five Skills through Hermes:

```bash
hermes skills check
hermes skills update query-cuebook
hermes skills update variant-hunter
hermes skills update chain-dispersion
hermes skills update morning-desk-brief
hermes skills update portfolio-watch
hermes skills audit
hermes skills list --source hub
```

## Verification

Maintainers run the shared [live verification gate](../INSTALL.md#live-verification-gate) after rollout.
