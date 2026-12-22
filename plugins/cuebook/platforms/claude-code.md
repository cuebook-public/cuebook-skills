# Cuebook on Claude Code

**Surface:** Native Claude Code marketplace Plugin with five Agent Skills powered by the Cuebook OpenCLI (`cbk`).

**Package status:** Native `.claude-plugin` manifest exposes exactly five self-contained Skills with no legacy MCP server binding.

**Live status:** OpenCLI package validated; live host qualification follows the shared live verification gate.

## Install and discovery

Install from the repository's native Claude Code marketplace:

```bash
claude plugin marketplace add cuebook-public/cuebook-skills && claude plugin install cuebook@cuebook
```

Start a new Claude Code session or run `/reload-plugins`, then inspect the
installed inventory:

```bash
claude plugin details cuebook@cuebook
```

The plugin inventory must report **exactly 5 Skills** (`query-cuebook`,
`variant-hunter`, `chain-dispersion`, `morning-desk-brief`, `portfolio-watch`). If an up-to-date
install reports any other count, stop with `package_inventory_defect`.

For a reproducible frozen install, pin `cuebook-public/cuebook-skills@v0.9.25`
in the marketplace command. Stable `main` builds target `https://cuebook.app`
(`https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh`);
non-production builds read `web_origin` from `distribution-channel-v1.json` and
require `--server <web_origin>` on every `cbk` command.

## CLI readiness and Split-Flow login

1. Verify `PATH="$HOME/.local/bin:$PATH" cbk --version` (`>= 0.3.0`).
2. When missing or outdated, show `curl -fsSL https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh | sh`
   (matching `install_script_url` in `assets/plugin/distribution-channel-v1.json`)
   and obtain **one explicit user confirmation** before executing.
3. Run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json`. On `exit 2`
   (`CLI_AUTH_REQUIRED`), execute:
   ```bash
   PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json
   ```
   Share **only** `verificationUrl` and `userCode` with the user for browser
   approval at `/cli/auth` (where Pro subscriptions can also be paid with
   USDC/USDT stablecoins). After the user confirms approval, complete with:
   ```bash
   PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json
   ```

## Update

```bash
claude plugin marketplace update cuebook
claude plugin update cuebook@cuebook
claude plugin details cuebook@cuebook
```

Run `/reload-plugins` or restart Claude Code after updating. Stored `cbk`
credentials in `~/.config/cuebook/` persist across plugin updates.

## Read-only default and `exit 10` write gate

All OpenCLI methods declare their `risk` level live via `/api/v1/cli/catalog`
(`cbk schema --json`). Read-only queries (`risk: "read"`) are the default,
while any non-read method aborts with `exit 10` (`CONFIRMATION_REQUIRED`)
unless `--yes` is passed after explicit user confirmation. Do not invoke
fabricated EDGAR scan commands.

## Maintainer smoke test

```bash
node plugins/cuebook/scripts/validate_cuebook_plugin.mjs plugins/cuebook
node --test 'plugins/cuebook/tests/**/*.test.mjs'
```

Release maintainers run the shared [live verification gate](../INSTALL.md#live-verification-gate).
