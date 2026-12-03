# Cuebook OpenCLI Plugin Architecture

This document defines the architectural invariants, wire-contract boundaries,
and release gates for the Cuebook OpenCLI Agent Skills repository. Structural
changes must update this file and its validators in the same commit.

## Layers

| Layer | Contents | Authority |
| --- | --- | --- |
| L0 — Go OpenCLI Gateway & `cbk` | `/api/v1/cli/*`, live `cbk schema` catalog, 11 `CLI_SCOPES`, Split-Flow device auth | Server runtime is authoritative; `assets/opencli-contract-v1.json` is this repo's verified wire snapshot |
| L1 — Public Agent Skills | `query-cuebook`, `variant-hunter`, `chain-dispersion`, `morning-desk-brief` | Exactly four discoverable Skills across every host |
| L2 — Skill-local resources | `references/*.md` and `evals/trigger_cases.json` inside each Skill | Loaded on demand without inflating startup Skill discovery metadata |
| L3 — Shared plugin assets | `distribution-channel-v1.json`, `plugin-index-v1.json`, `opencli-contract-v1.json`, `runtime-compatibility-v1.json` | Machine-validated channel, wire, and version contracts |
| L4 — Generated bundles | `skills/` and `plugins/runtime/cuebook/` | Never edited by hand; verified byte-for-byte in CI by `verify:release-bundles` |

## Four Public Skills, Zero Remote MCP Residue

Cuebook exposes **exactly four** public Skills:

1. `query-cuebook` — Core OpenCLI gateway entrypoint, readiness check, dynamic `cbk schema [domain]` inspection, `/tmp/*.json` redirection, and confirmation-gated `watch` writes.
2. `variant-hunter` — Institutional consensus-vs-fact collision workflow producing citation-backed Variant View Desk Notes and `cbk watch compile` kill switches.
3. `chain-dispersion` — SEC 10-K value-chain transmission (`pure` / `meaningful` purity) and second-order laggard screening.
4. `morning-desk-brief` — Pre-market watchlist, overnight 8-K, non-plan Form 4, KOL reversal, and macro/catalyst desk brief.

All retired Frame visual authoring modules, community skill submission flows,
Playwright/Chromium dependencies, and remote `/mcp` descriptors remain deleted
and blocked by `validate_cuebook_plugin.mjs` and `validate_skill_closure.mjs`.

## Safety & Authentication Invariants

1. **Channel isolation**: Every generated Skill bundle carries `assets/plugin/distribution-channel-v1.json`. When `channel === "development"`, every `cbk` invocation must include `--server <web_origin>` (read from the channel manifest).
2. **User-confirmed installation**: Agents check `PATH="$HOME/.local/bin:$PATH" cbk --version` (`>= 0.2.0`) and must obtain explicit user confirmation before executing `curl -fsSL <install_script_url> | sh`.
3. **Zero-secret Split-Flow login**: Agents start device login with `cbk auth login --no-wait --json`, display only `verificationUrl` and `userCode`, wait for user confirmation on `/cli/auth`, and finalize with `cbk auth login --complete --json`. Raw `deviceCode`, `cbk_at_*`, `cbk_rt_*`, and `cbk_pat_*` secrets are never echoed.
4. **Exit-10 write gate**: Only `watch.item.create` and `watch.item.stop` (`watch:write`) are non-read methods. Without `--yes`, `cbk` exits locally with code `10` (`confirmation_required`); agents never pass `--yes` without explicit user confirmation and never auto-retry non-read requests.

## Drift Gates

| Risk | Deterministic Gate |
| --- | --- |
| Generated bundle drift | `npm run verify:release-bundles` |
| Wire & Skill contract drift | `npm run validate:plugin` & `npm run validate:runtime` |
| Broken links / retired Skill residue | `npm run validate:closure` |
| Branch channel mismatch (`main` vs `dev`) | `npm run distribution:check -- --expected-channel <production\|development>` |
| Non-English text in canonical sources/bundles | `npm run validate:english` (`README.zh-CN.md` is the sole localized exception) |
| Version surface drift | `npm run release:check` (`prepare_release.mjs`) |
