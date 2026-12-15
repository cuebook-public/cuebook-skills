# Cuebook on generic Agent Skills clients

**Surface:** Five self-contained Agent Skills executing the zero-dependency Cuebook CLI (`cbk`) over a local POSIX shell.

**Package status:** Bundle structure, embedded `distribution-channel-v1.json`, and local reference closure are validated.

**Live status:** Behavior is host-dependent until qualified under the shared live verification gate.

## Use the built bundles

Always distribute the generated `skills/` bundles rather than raw plugin sources:

```bash
node plugins/cuebook/scripts/build_release_skills.mjs plugins/cuebook <output-dir>
```

Each generated Skill directory (`query-cuebook`, `variant-hunter`, `chain-dispersion`, `morning-desk-brief`, `portfolio-watch`) contains exactly one root `SKILL.md` plus `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json`. Copy those five directories into the host's `.agents/skills/` path. No remote MCP configuration is used.

## CLI installation, auth, and `exit 10` write boundary

1. Check `PATH="$HOME/.local/bin:$PATH" cbk --version` (`>= 0.3.0`).
2. If missing or outdated, display the official channel installer and wait for explicit user confirmation before executing:
   ```bash
   curl -fsSL https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh | sh
   ```
3. Bind the active channel server origin consistently across all commands:
   ```bash
   export CUEBOOK_SERVER_URL="https://cuebook.xyz"
   PATH="$HOME/.local/bin:$PATH" cbk whoami --server https://cuebook.xyz --json
   ```
<<<<<<< HEAD
4. On `exit 2` (`CLI_AUTH_REQUIRED`), run Split-Flow device login against the same server origin (`cbk auth login --no-wait --server https://cuebook.xyz --json` -> user approves `userCode` at `https://cuebook.xyz/cli/auth` -> `cbk auth login --complete --server https://cuebook.xyz --json`). If `whoami` already succeeded with `data.accessTier === "none"` (`SUBSCRIPTION_REQUIRED`), skip `auth login` and direct the user to `https://cuebook.xyz/cli/auth` to subscribe with USDC/USDT stablecoins.
=======
4. On `exit 2` (`CLI_AUTH_REQUIRED`), run Split-Flow device login against the same server origin (`cbk auth login --no-wait --server https://cuebook.xyz --json` -> user approves `userCode` at `https://cuebook.xyz/cli/auth` -> `cbk auth login --complete --server https://cuebook.xyz --json`). If `whoami` already succeeded with `data.accessTier === "none"` (`SUBSCRIPTION_REQUIRED`), skip `auth login` and direct the user to `https://cuebook.xyz/cli/auth` to subscribe with USDC/USDT stablecoins.
>>>>>>> 43dd6b60e759c0a57a5cb246ce0c99645dd79f3f
5. 38 of the 40 OpenCLI catalog methods across the 10 domains are strictly read-only (`:read` scopes only), while the 2 `watch:write` methods (`cbk watch create`, `cbk watch stop`) require `exit 10` explicit user confirmation (`--yes`).

For named host guides, see the [platform matrix](README.md). Maintainers qualify new hosts through the shared [live verification gate](../INSTALL.md#live-verification-gate).
