# Cuebook on generic Agent Skills clients

**Surface:** Four self-contained Agent Skills executing the zero-dependency Cuebook CLI (`cbk`) over a local POSIX shell.

**Package status:** Bundle structure, embedded `distribution-channel-v1.json`, and local reference closure are validated.

**Live status:** Behavior is host-dependent until qualified under the shared live verification gate.

## Use the built bundles

Always distribute the generated `skills/` bundles rather than raw plugin sources:

```bash
node plugins/cuebook/scripts/build_release_skills.mjs plugins/cuebook <output-dir>
```

Each generated Skill directory (`query-cuebook`, `variant-hunter`, `chain-dispersion`, `morning-desk-brief`) contains exactly one root `SKILL.md` plus `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json`. Copy those four directories into the host's `.agents/skills/` path. No remote MCP configuration is used.

## CLI installation, auth, and write safety

1. Check `PATH="$HOME/.local/bin:$PATH" cbk --version` (`>= 0.2.0`).
2. If missing or outdated, display the official channel installer and wait for explicit user confirmation before executing:
   ```bash
   curl -fsSL https://cuebook.app/cli/install.sh | sh
   ```
3. Run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json` (adding `--server https://cuebook.xyz` when `assets/plugin/distribution-channel-v1.json` declares `channel: "development"`).
4. On `exit 2`, use Split-Flow device login (`cbk auth login --no-wait --json` -> user approves `userCode` at `https://cuebook.app/cli/auth` -> `cbk auth login --complete --json`).
5. Enforce `exit 10` (`confirmation_required`) before passing `--yes` to `cbk watch create` or `cbk watch stop`, and never auto-retry writes.

For named host guides, see the [platform matrix](README.md). Maintainers qualify new hosts through the shared [live verification gate](../INSTALL.md#live-verification-gate).
