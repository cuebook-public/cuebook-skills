# Cuebook OpenCLI Plugin Architecture

This document defines the architectural invariants, wire-contract boundaries,
and release gates for the Cuebook OpenCLI Agent Skills repository. Structural
changes must update this file and its validators in the same commit.

## Layers

| Layer | Contents | Authority |
| --- | --- | --- |
| L0 — Go OpenCLI Gateway & `cbk` | `/api/v1/cli/*`, live `cbk schema` catalog, 11 `CLI_SCOPES` across 10 domains, Split-Flow device auth | Server runtime is authoritative; `assets/opencli-contract-v1.json` is this repo's verified wire snapshot |
| L1 — Public Agent Skills | `query-cuebook`, `variant-hunter`, `chain-dispersion`, `morning-desk-brief`, `portfolio-watch` | Exactly five discoverable Skills across every host |
| L2 — Skill-local resources | `references/*.md`, `evals/trigger_cases.json`, and (portfolio-watch only) the zero-dependency `scripts/portfolio_watch.mjs` helper inside each Skill | Loaded on demand without inflating startup Skill discovery metadata |
| L3 — Shared plugin assets | `distribution-channel-v1.json`, `plugin-index-v1.json`, `opencli-contract-v1.json`, `runtime-compatibility-v1.json` | Machine-validated channel, wire, and version contracts |
| L4 — Generated bundles | `skills/` and `plugins/runtime/cuebook/` | Never edited by hand; verified byte-for-byte in CI by `verify:release-bundles` |

## Five Public Skills, Zero Remote MCP Residue

Cuebook exposes **exactly five** public Skills:

1. `query-cuebook` — Core OpenCLI gateway entrypoint, readiness check, dynamic `cbk schema [domain]` inspection, `/tmp/*.json` redirection, and 10-domain OpenCLI routing (34 read-only methods + 2 `exit 10` confirmation-gated `watch:write` methods).
2. `variant-hunter` — Institutional consensus-vs-fact collision workflow (including `cbk assets lockup` supply overhang) producing citation-backed Variant View Desk Notes and read-only `cbk watch compile` sentinel drafts.
3. `chain-dispersion` — SEC 10-K value-chain transmission (`pure` / `meaningful` purity) and second-order laggard screening.
4. `morning-desk-brief` — Pre-market watchlist, overnight 8-K, non-plan Form 4, KOL reversal, 7-day IPO/token unlock hazard, and macro/catalyst desk brief.
5. `portfolio-watch` — Holdings companion: the user states positions, a check cadence, and a delivery channel; a bundled local helper builds a compact multi-source dossier and state card per holding at cold start, keeps a seen-item ledger on the user's machine, and on each check surfaces only new items, ranked by source tier, for the agent to judge against the stored watchpoints and deliver.

All retired Frame visual authoring modules, community skill submission flows,
Playwright/Chromium dependencies, and remote `/mcp` descriptors remain deleted
and blocked by `validate_cuebook_plugin.mjs` and `validate_skill_closure.mjs`.

## Safety & Authentication Invariants

1. **Channel isolation**: Every generated Skill bundle carries `assets/plugin/distribution-channel-v1.json`. When `channel === "development"`, every `cbk` invocation must include `--server <web_origin>` (read from the channel manifest).
2. **User-confirmed installation**: Agents check `PATH="$HOME/.local/bin:$PATH" cbk --version` (`>= 0.3.0`) and must obtain explicit user confirmation before executing `curl -fsSL <install_script_url> | sh`.
3. **Zero-secret Split-Flow login**: Agents start device login with `cbk auth login --no-wait --json`, display only `verificationUrl` and `userCode`, wait for user confirmation on `/cli/auth`, and finalize with `cbk auth login --complete --json`. Raw `deviceCode`, `cbk_at_*`, `cbk_rt_*`, and `cbk_pat_*` secrets are never echoed.
4. **Read-only default & `exit 10` write confirmation**: 34 of the 36 catalog methods across the 10 domains carry `risk: "read"`. Only `watch.items.create` and `watch.items.stop` carry `risk: "write"` (`watch:write`) and abort with `exit 10` (`CONFIRMATION_REQUIRED`) unless `--yes` is passed after explicit user approval. Fabricated full-text EDGAR scan commands remain blocked by `validate_cuebook_plugin.mjs`.
5. **Local-only holdings and user-owned messaging**: `portfolio-watch` stores holdings, quantities, cost basis, state cards, and its seen ledger only in `~/.cuebook-portfolio-watch/`; only ticker symbols reach Cuebook. Telegram delivery uses a bot the user creates, with credentials read from the user's environment or a private `notify.env`; no token is requested, echoed, or stored by a Skill, and recurring checks spend heavy-quota calls only on `scout cues` event coverage, inside a per-check and a daily budget.

## Drift Gates

| Risk | Deterministic Gate |
| --- | --- |
| Generated bundle drift | `npm run verify:release-bundles` |
| Wire & Skill contract drift | `npm run validate:plugin` & `npm run validate:runtime` |
| Broken links / retired Skill residue | `npm run validate:closure` |
| Branch channel mismatch (`main` vs `dev`) | `npm run distribution:check -- --expected-channel <production\|development>` |
| Non-English text in canonical sources/bundles | `npm run validate:english` (`README.zh-CN.md` is the sole localized exception) |
| Version surface drift | `npm run release:check` (`prepare_release.mjs`) |
