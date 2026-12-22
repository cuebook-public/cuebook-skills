# Cuebook on Codex and Codex CLI

**Surface:** Cuebook Plugin with five Agent Skills powered by the thin dynamic Cuebook CLI (`cbk`).

**Package status:** Validated locally (`plugins/runtime/cuebook` with zero legacy MCP descriptors).

**Live status:** OpenCLI package validated; end-to-end Split-Flow verification governed by the live verification gate.

## Install and discovery

```bash
codex plugin marketplace add cuebook-public/cuebook-skills
codex plugin add cuebook@cuebook
```

Skills are discovered from `plugins/runtime/cuebook/skills/`. Codex loads
exactly five `SKILL.md` entrypoints at startup:

- `query-cuebook`
- `variant-hunter`
- `chain-dispersion`
- `morning-desk-brief`
- `portfolio-watch`

The default marketplace tracks stable releases on `main` (`https://cuebook.app`,
installer `https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh`). Non-production checkouts read
`web_origin` and `install_script_url` from `distribution-channel-v1.json` and
pass `--server <web_origin>` on every `cbk` call. Add `--ref v0.9.25` only
when you intentionally want a tag-pinned install.

After installing or updating the Plugin, quit and reopen the Codex app (or
restart Codex CLI) before starting a new task so the refreshed Skill snapshot
loads cleanly.

## CLI readiness and Split-Flow authentication

Cuebook Skills execute through `cbk` rather than a remote MCP connector:

1. Check `PATH="$HOME/.local/bin:$PATH" cbk --version` (`>= 0.3.0`).
2. If `cbk` is absent or `< 0.3.0`, present the official installer command
   (`curl -fsSL https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh | sh`,
   matching `install_script_url` in `distribution-channel-v1.json`) and wait for **one explicit user
   confirmation** before running it. Never auto-install silently.
3. Run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json` (adding
   `--server <web_origin>` when `channel === "development"`).
4. On `exit 2` (`CLI_AUTH_REQUIRED`), run:
   ```bash
   PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json
   ```
   Show **only** `verificationUrl` and `userCode` to the user. The user approves
   requested domain scopes in their browser at `/cli/auth` (and can activate Pro
   monthly/quarterly/annual access with USDC/USDT stablecoins on that same page
   if needed). Once the user confirms, run:
   ```bash
   PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json
   ```

## Update

```bash
codex plugin marketplace upgrade cuebook
codex plugin add cuebook@cuebook
```

If `codex plugin marketplace list` points `cuebook` at a local checkout, update
that checkout with Git and run `codex plugin add cuebook@cuebook` directly.
Existing `cbk` OAuth refresh sessions (30-day rolling refresh with automatic 2h
access-token rotation) remain stored in `~/.config/cuebook/`.

## Read-only default and `exit 10` write gate

All OpenCLI methods declare their `risk` level live via `/api/v1/cli/catalog`
(`cbk schema --json`). Read-only queries (`risk: "read"`) are the default,
while any non-read method aborts with `exit 10` (`CONFIRMATION_REQUIRED`)
unless `--yes` is supplied after explicit user confirmation. Do not invoke
fabricated EDGAR scan commands.

## Maintainer smoke test

```bash
node plugins/cuebook/scripts/validate_cuebook_plugin.mjs plugins/cuebook
```

Release maintainers run the shared [live verification gate](../INSTALL.md#live-verification-gate).
