# Changelog

## Unreleased

## 0.9.25 — 2026-12-22

- Decoupled `query-cuebook` and the OpenCLI wire contract (`opencli-contract-v1.json`) from static CLI endpoint lists in favor of live discovery via `GET /api/v1/cli/catalog` (`cbk schema --json`, `cbk tools list --json`, `X-Cuebook-Schema-Version`):
  - Rewrote `plugins/cuebook/skills/query-cuebook/SKILL.md` around protocol-level readiness, live `/api/v1/cli/catalog` discovery, generic positional/comma-array syntax, `/tmp/*.json` redirection, and risk-driven `exit 10` (`--yes`) write gating without hardcoding business commands or method counts.
  - Removed the static `plugins/cuebook/skills/query-cuebook/references/opencli-command-reference.md` table and replaced static `scopes` / `domains` / `methods` snapshots in `opencli-contract-v1.json` and `opencli-contract-v1.schema.json` with dynamic `catalog` and `write_gate` protocol definitions.
  - Updated `validate_cuebook_plugin.mjs`, unit tests, and repository/platform documentation to enforce live `/api/v1/cli/catalog` discovery and reject reintroduction of static endpoint inventories in `query-cuebook`.

## 0.9.24 — 2026-12-15

- Expanded the verified Cuebook OpenCLI (`cbk >= 0.3.0`) catalog contract from
  36 to 40 methods (38 read-only methods + 2 `exit 10` confirmation-gated
  `watch:write` methods across the 10 domains and 11 `CLI_SCOPES`):
  - Added 4 read-only catalog methods: `market.options.get` (`cbk market options`,
    US equity options GEX/DEX dealer exposure, OI walls, earnings implied vs
    actual moves, unusual whale prints, and daily ATM IV/PCR history),
    `market.derivatives.get` (`cbk market derivatives`, crypto cross-venue
    perpetual OI/funding across `Binance/Bybit/Hyperliquid/OKX`, top-trader vs
    global retail L/S divergence `binanceSmartVsRetailDivergence`, and
    `1h/4h/24h` forced liquidations), `assets.onchain.get` (`cbk assets onchain`,
    `DefiLlama` protocol/chain DeFi TVL, `24h/7d/30d` protocol fees, revenue &
    `holdersRevenue24hUsd`, and stablecoin circulating supply & `1d/7d/30d` net
    mints), and `smart.onchain.get` (`cbk smart onchain`, global or single-asset
    Top 10 CEX clean-reserve `24h/7d` netflows excluding exchange own tokens
    plus Hyperliquid Top 100 whale net exposure and `[-15%, +15%]`
    `liquidationClusters15Pct` bands), with `UNSUPPORTED_ASSET_CLASS` guardrails
    on crypto-only methods.
  - Enriched `market.flow.get` (`cbk market flow`) and `pack.ticker.dossier`
    (`cbk pack +ticker`) for crypto symbols with perpetual OI/funding,
    top-trader vs global L/S ratios, `24h` liquidations, `derivatives`,
    `onchainFundamentals`, and `onchainSmartMoney` summaries.
  - Updated the `query-cuebook`, `variant-hunter`, `morning-desk-brief`, and
    `portfolio-watch` public Agent Skills and command reference documentation to
    route equity options and the crypto derivatives/on-chain triad across
    discovery, consensus collision, pre-market desk sweeps, and holdings
    baseline/cadence checks.

- Upgraded the minimum Cuebook OpenCLI (`cbk`) requirement to `>= 0.3.0` across
  all public Skills, `runtime-compatibility-v1.json`, and `opencli-contract-v1.json`:
  - Expanded the verified OpenCLI wire contract to 10 domains, 11 `CLI_SCOPES`
    (adding `watch:read` and `watch:write`), and 36 catalog methods (documenting
    `assets.discussion.get`, `me.following.get`, `calendar.ipo.list`,
    `assets.lockup.get`, `watch.plan.compile`, `watch.items.create`,
    `watch.items.list`, and `watch.items.stop`, alongside upgraded
    `calendar.events.upcoming --types` and `pack.ticker.dossier` `lockupOverview`,
    with `exit 10` confirmation gating on the 2 `watch:write` methods).
  - Updated `morning-desk-brief` (`--domain ...,assets`) to scan 7-day
    `ipo_lockup` and `token_unlock` windows via `cbk calendar upcoming --types`,
    distinguish `nominalUnlockDateEt` from `effectiveTradeDateEt`, and inspect
    rollover shares, `Form 144` notices, and `8-K` underwriter waivers via
    `cbk assets lockup`.
  - Updated `variant-hunter` (`--domain ...,assets,...,watch`) to collide
    cross-asset unlock/float ratios (`pctOfCirculatingOrFloat`), conditional
    `priceGate` walls, and `Form 144` / non-plan `Form 4` selling conversion via
    `cbk assets lockup` + `cbk filings list`, and compile read-only falsification
    or price-gate watch sentinel drafts via `cbk watch compile`.

- Added a fifth public Agent Skill, `portfolio-watch`: the user states the
  positions they hold, a check cadence, and a delivery channel (chat, their own
  Telegram bot, or a host-native Telegram/WhatsApp channel). A bundled
  zero-dependency helper builds a compact multi-source cold-start dossier per
  holding (`assets profile` / `financials` / `chain`, `market technicals` /
  `flow`, `smart holders` / `insiders`, `filings list`, `kol stances` counts),
  stores an agent-written state card with watchpoints, and on each check
  returns only unseen items ranked by source tier (market, official, media,
  digest) with urgent ones flagged: filings, non-plan insider trades, price
  moves scaled to the holding's own range, stored levels crossed, positioning
  shifts, macro prints, and event coverage from a budgeted number of
  `scout cues` calls. Individual commentator posts and source links are left
  out. A local ledger guarantees nothing is alerted twice, the state card is
  rewritten when it goes stale, and judgment and wording stay with the agent.
  Holdings never leave the machine and no messaging token enters a
  conversation. The helper runs `cbk` calls four at a time under a 60-per-minute
  ceiling (half the default read limit), retries once on a rate-limit answer,
  shares the cold-start reads with the first check through a short-lived local
  cache, skips corporate-only methods for crypto, commodities, and funds, and
  still runs when the Skill is installed through a symlinked directory.
- Migrated the repository to the Cuebook OpenCLI (`cbk >= 0.2.0`) architecture:
  retired the legacy Frame visual authoring modules, community skill submission
  flow, Playwright/Chromium dependencies, OpenAI MCP submission packet, Hermes
  MCP OAuth bridge, and remote `.mcp.json` connectors.
- Shipped four self-contained English public Agent Skills (`query-cuebook`,
  `variant-hunter`, `chain-dispersion`, `morning-desk-brief`) with embedded
  `assets/plugin/distribution-channel-v1.json` channel manifests, user-confirmed
  `install.sh` readiness checks, zero-secret Split-Flow device login
  (`--no-wait` / `--complete`), 11 fine-grained `CLI_SCOPES`, dynamic
  `cbk schema` discovery, `/tmp/*.json` large-output handling, and `exit 10`
  (`confirmation_required`) high-risk write gates.

## 0.9.23 — 2026-08-01

- Added a fail-closed Hermes OAuth bridge with an explicit Telegram DM
  `/cuebook-auth` command. It delegates to the native loopback Dashboard OAuth
  flow, validates the complete Cuebook authorization URL contract, reuses a
  concurrent flow, and refreshes MCP Tool discovery after approval; the Hermes
  guide now uses a generated `skills/index.json` and complete self-contained
  well-known Skill bundles instead of unauthenticated GitHub REST installation.

## 0.9.22 — 2026-07-31

- Added one branch-aware `INSTALL.md` entrypoint for AI-led installation across Plugin, Agent Skills, and MCP-only hosts. It routes to named or generic platform adapters, centralizes authentication and readiness gates, and lets clients copy a stable document link instead of embedding the full installation policy.
- Split the 39-module authoring tree from one generated `plugins/runtime/cuebook` host bundle, so Codex, Claude Code, and OpenClaw resolve exactly three public Skills plus one Cuebook MCP descriptor; added byte-parity and resolved-inventory gates, and separated the ordinary install quick path from maintainer release verification.

## 0.9.21 — 2026-07-30

- Query can now discover community Skills and resolve the exact reviewed version frozen into a Frame or handoff. Stable install refs are server-owned and separate from creator handle and semver; exact reads surface the distribution commit, package sha256, and version-specific capability disclosure without claiming installation. The additive Query route advances the internal Skill catalog to 1.31.0.
- Kept creator identity server-bound across Frame and community publication: the connected Cuebook OAuth grant supplies the account, and no public Skill asks for or accepts an account name or handle as authority.
- Added one machine-readable runtime compatibility contract to the Plugin and all three generated public Skill bundles, including deterministic content hashes, host-owned compatible updates, confirmation for major or capability expansion, session pinning until reload, and an honest OpenClaw host-override boundary for HTTP MCP.
- Pointed the Claude marketplace entry at the real `plugins/cuebook` bundle root so Claude Code and compatible OpenClaw discovery see the same three Skills and canonical MCP descriptor without duplicating Skill prose.
- Added default-English language navigation plus a Simplified Chinese root README for the official and community Skill repositories, while keeping canonical Skill instructions and generated bundles English-only.

## 0.9.20 — 2026-07-29

- Promoted the Frame MCP v3 publishing contract to the stable channel, keeping the one-preview creator path direct while preserving OAuth, prepared-hash, publish-token, idempotency, signed-upload, and immutable-release enforcement.
- Adapted the full Frame expression system to the 1866 x 1200 publication master and 622 x 400 phone display box, with taller layouts, broader palette and composition diversity, causal topology variants, visible creator-lens labeling, and regression coverage for clipping, directionality, and checkable future criteria.
- Extended the branch distribution gate to rewrite and validate every Cuebook JSON Schema `$id`, preventing production bundles from retaining development-origin schema identifiers while keeping the `dev` channel aligned with its development origin.

## 0.9.19 — 2026-07-26

- Removed Frame withdrawal end to end from the Skill/plugin contract. Published Frames are permanent; unchanged copy, references, or visuals use an append-only Correction, while changed thesis or economics require a new Frame. The intent schema, creation actions, platform guides, reviewer runbook, and Tool annotations no longer expose a withdrawal route or consent gate.
- The capability map now targets the finalized `frame-mcp-phase-b-v2` 18-Tool family, adds the previously omitted child-note read/publish Tools, and pins the backend tool-manifest and schema-catalog fixture hashes.

## 0.9.18 — 2026-07-24

- Frame publication now stages at preview and publishes in one call: the moment a rendered Frame is presented, the frozen PNG's reserve, signed PUT, and media completion run silently against the quarantine store (never a publication, abandoned stagings expire backstage), so explicit publish intent costs a single `complete_frame_publish` — the SKILL, publish workflow, capability-map sequence, its schema, and the plugin validator all encode the staged contract.
- `preflight_frame_publish` joins the 19-tool Frame family as a read-only publishability dry run (assets, settlement schedule, entry-observation availability; no draft, upload, or ledger writes), scoped by the workflow to genuinely-in-doubt publishes rather than a routine pre-publish gate.
- The failure budget now tells the truth about retries: a blocked (`reprepare_required`) completion is condition-bound and retries once with the SAME idempotency key (completed sub-steps replay, no orphan drafts), a lost success replays the journaled receipt as `idempotent_replay: true`, and only true domain rejections stop the flow.
- Every market-grammar pairing (grammars, compositions, relationships, observation tests, main transforms, image jobs) moves into `references/frame-market-grammar-pairings.json` as one machine-readable source loaded by the preview validator — no more reverse-engineering validator source to author a render job.
- The render audit gains a warning-tier text-collision check built on the layout's own char-unit widths; the 0723 production regression pair validates it (the broken two-curve variant warns on the exact 84x15px event-label × series-label overlap, the shipped variant and the full test suite stay clean).

## 0.9.17 — 2026-07-24

- Added `author-cuebook-skill`, a third public entrypoint and the conversational front door for community skill marketplace submission: it collects a creator-authored package (one root SKILL.md plus references markdown or JSON, no scripts, at most 40 files, 512 KiB zip cap), runs a local structural pre-check with a new CommunitySkillSubmissionV1 schema and validator, confirms one manifest card (slug, display name, summary, description, semver version, declared capability tier with reasoning, license), and walks the signed upload contract (`begin_skill_publish`, HTTP PUT, `complete_skill_publish`) at most once per task; every truthful receipt reads "submitted for review", and listing happens only after Cuebook's automated gates plus, for write-capable skills, human review distribute the package to the community repo.
- Registered the four community tools in the capability map — public `list_community_skills` and `get_community_skill` reads plus the `begin_skill_publish` / `complete_skill_publish` submission pair behind the one-time `cuebook.community.publish` consent — extended the scope schema and validator expectations accordingly, added the skill to the create module and skill catalog (catalog 1.29.0), raised the public discovery surface from two to three bundles across the builder, plugin validator, marketplace manifests, OpenAI submission packet, and platform docs, and recorded the marketplace boundary in the architecture contract.

## 0.9.16 — 2026-07-23

- Query gains a recent-interests readback: the new `get_interest_profile` tool (same one-time memory read grant, no extra step-up) returns the creator's decaying recent-attention affinities, and the Decision Memory Coach voices them as one natural observation — never as system labels or disclaimers, never as personality, style, or discipline, never to raise a claim level, and never as provenance for a memory proposal; cold-start profiles are stated plainly as not enough signal.
- Memory proposal discipline now documents the exact provenance grammar the server enforces: `source_refs` accept only `cuebook://decision/episodes/{id}` (the creator's own) or `cuebook://frames/{id}` (own or public) with real UUID v7 ids — aliases like `/previous` and interest/tagore namespaces are rejected — and the `idempotency_key` must be a UUID v7 (common v4 generators are rejected by the contract).
- Registered `get_interest_profile` in the capability map (28 audited tools) as an explicit on-demand read, updated the plugin validator's tool and tier expectations, and noted the interest readback in the architecture contract's module residency line.

## 0.9.15 — 2026-07-23

- Frame publication master generation change (owner decision 2026-07-23): the single publication PNG becomes 1866 x 1200, authored on a 1244 x 800 canvas against a 622 x 400 phone display box and rasterized at 3x display scale (1.5x capture), replacing the 2488 x 1056 / 1244 x 528 / 622 x 264 system across every skill, reference, schema, validator, renderer, and test; the TradingView attributed-snapshot aspect gate follows to near-1.56:1, the capture pipeline emits viewpoint-1866.png under the renamed wide_1866 render profile, and servers keep reading historical 2488 x 1056 masters unchanged.

## 0.9.14 — 2026-07-23

- The Decision Memory Coach's observed-behavior layer now cites the server-computed behavior observations included in the decision context pack (the creator's own public track-record facts, marked computed_observation with a pinned metric version) verbatim as its factual base, instead of re-deriving statistics from raw order lists; observations remain citable context only and never raise a claim's server-assigned support level.

## 0.9.13 — 2026-07-23

- Added ARCHITECTURE.md as the plugin's governance contract: the six-layer model, explicit criteria for choosing between internal pipeline skills and entry-embedded capability modules, a four-level routing truth hierarchy, the dormant capability registry, fast-preview budget rules, and the drift gates that referee them.
- Declared the built-but-unrouted capabilities in the release profile instead of leaving them ambient: the resumable advanced-workflow cluster (disabled from runtime bundles since 0.9.8) and the standalone viewpoint intake/opportunity-selection pair (superseded by the in-conversation interview; parked pending an owner decision).
- Aligned the deliverable taxonomy with the query menu by adding the creation handoff to the module routing rules, and removed stray compiled-Python cache artifacts from the source tree.

## 0.9.12 — 2026-07-23

- Added a Decision Memory Coach behind the same two public Skills: on explicit request, Query can replay the creator's own past decisions with their frozen pre-trade plans, execution and outcomes, inspect saved memories, or answer "how does Cuebook see me" — always inside the server-computed per-claim support ceilings, with current statements never masquerading as history and candidate memories clearly separated from confirmed ones.
- Memory uses two dedicated one-time step-up scopes (read, propose) that are never bundled with the standard or creator grants; confirming, correcting, rejecting, and forgetting memories stay inside Cuebook, and no external client can manage them.
- Create can now propose at most one unconfirmed memory candidate at the end of a task, only on an explicit "remember this" or one clearly qualified post-publication insight, with a validator that blocks markup payloads, ungrounded proposals, and single-task personality claims; rejected claims are never re-proposed.
- Added bounded request validators for the new memory surfaces, registered the three memory tools in the capability map as explicit on-demand reads plus one create-side proposal, and raised the fast-preview input ceiling from 110k to 112k bytes to carry the new routing lines while keeping the hard gate.

## 0.9.11 — 2026-07-22

- Added two optional, separately installed TradingView connectors behind the same two public Skills, without a third entrypoint: a local Desktop/CDP bridge for the creator's own charts and a network research server, each restricted to an audited read subset that excludes persistent-state, security-sensitive, and opaque buy/sell-stance tools.
- Query can now, on explicit request, inspect the currently open TradingView Desktop chart with exact identity binding, run one bounded research pass, and produce one high-density focused capture of the latest structure — recent bars fill the surface, the price axis stays legible, and raw captures remain local analysis material rather than publishable evidence.
- Create can turn a rights-cleared official TradingView snapshot into one plain finished bitmap through the existing image audit: visible TradingView attribution, confirmed overlay rights, applicable price lock, and undistorted geometry are required, focus and audit records stay local quality gates, and every failed condition falls back to Cuebook-native rerendering.
- Create can also place a separately confirmed, enumerated set of levels, zones, checkpoints, notes, or historical segments on the creator's local TradingView chart as a verified drawing transaction that preserves existing drawings and rolls back atomically on failure; Frame and canvas remain separate confirmed outputs.
- Normalized mixed requests through one intent contract that routes by effect, orders dependent steps, and defaults ambiguity to a single read-only answer; asset search results are now treated as ranked candidates, and only an exact identity match binds an asset.

## 0.9.10 — 2026-07-22

- Softened public uncertainty language across Frame copy and visuals: counter-signals now read as optional reasons to reassess rather than hard invalidation, falsification, or self-correction statements, while structured settlement semantics stay unchanged.
- Made Frame body shape adaptive to the idea, with varied paragraph count, weight, opening rhythm, and closing move instead of a repeated observation-to-risk template.
- Expanded copy-capacity and regression gates so layered viewpoints can breathe without forcing simple ideas to fill the same length or exposing Markdown and memo-style headings.

## 0.9.9 — 2026-07-22

- Added creator-owned compound Frames for ideas such as “TSLA rises while NVDA stays within ±5%”: Cuebook freezes two independent same-session conditions at one creator-owned deadline, makes the AND rule visible in copy and graphics, and publishes both legs through the same atomic path.
- Added creator-owned relative Frames: natural language such as “NVDA should outperform TSLA” now freezes a two-asset equal-notional return-spread settlement, keeps both legs visible in normalized comparison graphics, and uses the same atomic publication path without implying an executed trade.
- Made creator-owned Frame bodies first-person by default while keeping facts, reported evidence, and other Cues correctly attributed; public copy now rejects bracketed evidence-taxonomy headings and memo-style verification blocks without inventing positions or personal experience.
- Added creator-confirmed terminal range Frames for ideas such as “this asset will not move much”: the creator chooses the exact horizon and symmetric ± band, Cuebook settles inclusively on the absolute endpoint return, and whole-window barrier claims remain explicitly unsupported rather than being silently reinterpreted.
- Deepened the creator interview without turning it into a form: Cuebook now normally opens one compact Cue-backed thought-anchor exchange and may ask one final consequential follow-up, while preserving an immediate skip and reusing the same bounded research read.
- Added a locale-aware Creator Voice Polish inside the existing drafting pass: it removes clustered AI writing habits while preserving creator meaning, attribution, evidence typing, numbers, timing, and settlement without an external dependency or extra model round.

## 0.9.8 — 2026-07-21

- Removed the advanced workflow closure, draft-assembly validator, and lower-level initial-publication compatibility actions from generated runtime Skill bundles; ordinary creation now exposes only the atomic Frame publication route while source compatibility tests remain intact.
- Documented Claude Code Auto-mode recovery without weakening host safety: approve only the exact atomic publication actions, never the entire Cuebook MCP server, and treat legacy draft calls as a stale-session signal rather than a reason to repair market-calendar data.

## 0.9.7 — 2026-07-21

- Removed every implicit creator-horizon default: explicit user timing now has absolute priority, while Cuebook may offer at most two Cue- or catalyst-informed proposals only when requested and only after creator acceptance.
- Excluded the legacy cross-repository assembly golden from runtime Skill bundles and clarified that ordinary initial Frame publication uses the atomic completion Tool rather than the draft-and-prepare compatibility path.

## 0.9.6 — 2026-07-21

- Made every tracked repository text surface English-only, including public documentation, Skill instructions, internal modules, fixtures, evaluation cases, tests, renderer copy, and generated bundles.
- Added a repository-wide English validation gate while preserving multilingual request recognition through explicit Unicode code-point escapes.
- Refined English mobile visual copy and layout budgets so translated labels remain legible without weakening Cuebook's diverse chart and editorial grammars.
- Documented the required host restart after a version-changing Codex Plugin refresh so new tasks cannot retain a stale in-memory Plugin or Tool snapshot.

## 0.9.5 — 2026-07-21

- Made a successful `complete_frame_publish` result the absolute end of the ordinary creator flow: no second confirmation, receipt parsing, ID extraction, reconciliation, sharing setup, Paper Trade call, or post-publication readback.

## 0.9.4 — 2026-07-21

- Curated the Claude Code marketplace to exactly two self-contained public Skills, preventing its conventional `skills/` scan from also loading the 38 internal source modules.
- Added Claude marketplace version pinning, release automation, inventory regression checks, and released-tag installation guidance.

## 0.9.3 — 2026-07-21

- Separated explicit authentication, missing-plugin discovery, and network or proxy failures so an authenticated creator is never sent through duplicate OAuth after a transport error.
- Removed the legacy draft-and-prepare actions from the creator menu; ordinary initial publication now exposes only the uploaded-master `complete_frame_publish` action, while correction and withdrawal keep their dedicated paths.

## 0.9.2 — 2026-07-21

- Unified Frame publication with Cuebook's displayed price snapshot: a fresh realtime observation when available, otherwise the latest completed close or sole stored observation.
- Removed the duplicate freshness and provider-period publication gate, and kept a missing price creator-facing only when Cuebook has no stored display price for the asset.

## 0.9.1 — 2026-07-21

- Made Frame publication explicitly independent of market hours: creators can publish equities, ETFs, and indexes before open, after close, on weekends, and on exchange holidays using the latest eligible persisted observation.
- Prevented Agents from presenting `missing_eligible_observation` as a reason to wait for the next trading session; it is a temporary data-availability condition only.

## 0.9.0 — 2026-07-21

- Reduced ordinary Frame publication after approval to one upload reservation, one signed image PUT, and one high-level publish call; media processing, manifest registration, draft assembly, preparation, and baseline capture now stay server-side.
- Reused the preview runner's frozen PNG hash and byte size so publication no longer rereads design references, reruns image audits, rebuilds release contracts, polls media, or performs post-publish readback.
- Added the fast initial-publish MCP contract and the deadline observation policy that can seal a persisted realtime price or provider-official completed close already shown by Cuebook.

## 0.8.0 — 2026-07-21

- Clarified the in-place Codex update path for local-checkout marketplaces, which refresh with `codex plugin add` and do not support `marketplace upgrade`.
- Added OpenAI Plugins Directory submission metadata, deterministic reviewer fixtures, and a two-entrypoint upload bundle gate.
- Replaced non-English catalog prompts with concise English starters and added public privacy, terms, and support metadata.
- Documented one transparent creator authorization covering research, simulated Paper Trade, and Frame scopes while preserving explicit action confirmation.

## 0.7.0 — 2026-07-21

- Reframed creation as one Cuebook experience: recognize the creator's edge, expand it with the smallest useful Cue or market relationship, lock the meaning once, reveal one relationship visually, and preserve it with a future checkpoint.
- Added a specific post-preview reveal and warmer post-publication recognition so Cuebook's contribution is visible without provider narration, generic praise, or workflow theater.
- Split context regression gates into a sub-110k fast-preview input and a sub-40k on-demand publication input, keeping the Frame capability contract out of the preview lane until it is needed.
- Added safe `release:prepare`, `release:check`, and `release:verify` automation that synchronizes package manifests, pinned install refs, changelog notes, and generated bundles without committing, tagging, pushing, deploying, or touching OAuth.
- Replaced the dirty-tree-sensitive generated-bundle gate with an isolated byte-for-byte rebuild comparison, so a release can be verified before its commit exists.
- Documented Cuebook's creator experience, release workflow, and separation between public package versions and frozen internal catalog or wire versions.

## 0.6.0 — 2026-07-20

- Rebuilt Frame creation around one 2488 × 1056 publication master authored for a 622 × 264 mobile display; no compact, web, thumbnail, or OG authoring variants.
- Added phone-scale expression gates and validated eleven distinct visual families across curves, relative strength, drawdowns, correlation, events, thresholds, scenarios, mechanisms, evidence tension, Creator Lenses, and long-short contributions.
- Made relative-view visuals select the evidence transform that actually supports the tested observation.
- Expanded the reasoned Frame body while keeping the first paragraph useful as a feed lead and the image intentionally sparse.
- Simplified ordinary publication to the direct preview-to-Frame lane and removed generated HTML, canonical links, browser readback, and post-publish `get_frame` from the creator flow.
- Standardized eligible single-asset settlement on the creator's exact deadline, with session selection remaining backstage.
- Documented in-place Plugin updates that preserve the existing MCP configuration and OAuth grant.

## 0.5.0 — 2026-07-19

- Reduced Codex discovery to two public Skills with internal modules packaged as on-demand references.
- Added the Cuebook Plugin distribution, remote MCP configuration, platform guides, and deterministic Frame expression system.
