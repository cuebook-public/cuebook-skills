<p align="center">
  <img src="assets/icon.png" width="96" height="96" alt="Cuebook logo" />
</p>

<h1 align="center">Cuebook OpenCLI Plugin</h1>

<p align="center">
  <strong>Institutional market intelligence, variant perception, supply-chain dispersion, morning desk briefs, and portfolio holdings monitoring via the thin dynamic Cuebook CLI (<code>cbk</code>).</strong>
</p>

<p align="center">
  <img alt="Five public skills" src="https://img.shields.io/badge/public_skills-5-4C6FFF?style=flat-square&amp;labelColor=111111" />
  <img alt="Node.js 22 or newer" src="https://img.shields.io/badge/Node.js-%E2%89%A522-3C873A?style=flat-square&amp;labelColor=111111" />
</p>

<p align="center">
  <a href="INSTALL.md"><strong>Install with an AI Agent</strong></a> ·
  <a href="#install">Install</a> ·
  <a href="#public-skills">Public Skills</a> ·
  <a href="#security-and-auth">Security &amp; Auth</a> ·
  <a href="ARCHITECTURE.md">Architecture</a> ·
  <a href="#validate">Validate</a>
</p>

---

The Cuebook Plugin packages five self-contained Agent Skills backed by the zero-dependency Cuebook CLI (`cbk >= 0.3.0`). All legacy remote `/mcp` connectors and browser-rendering dependencies have been retired in favor of deterministic OpenCLI commands discovered live from `/api/v1/cli/catalog`, fine-grained scope authorization, and Split-Flow device login.

## Install

Start from the canonical [AI-agent installation entrypoint](INSTALL.md), or install directly on Codex and Claude Code:

```bash
# Codex
codex plugin marketplace add cuebook-public/cuebook-skills
codex plugin add cuebook@cuebook

# Claude Code
claude plugin marketplace add cuebook-public/cuebook-skills && claude plugin install cuebook@cuebook
```

Pin `--ref v0.9.25` when you want an immutable release tag; `main` tracks stable production releases (`https://cuebook.app`), while non-production checkouts read `web_origin` from `distribution-channel-v1.json` and pass `--server <web_origin>`.

## Public Skills

| Skill | Workflow | Core Signals & Inputs | Write Boundary |
| --- | --- | --- | --- |
| **`query-cuebook`** | General OpenCLI entrypoint & router | Readiness checks, live `/api/v1/cli/catalog` (`cbk schema --json`) discovery across all 10 domains, and `/tmp/*.json` output handling | Read-only default; `exit 10` `--yes` gate on writes |
| **`variant-hunter`** | Consensus vs. primary-fact Variant View Desk Note | Street/KOL baseline (`pack +variant`, `scout web`, `kol stances`) vs. SEC financials, guidance & estimates, lockups, equity/ETF options & short interest, crypto derivatives & on-chain flows, transcripts, Form 4/144, and Polymarket odds + `watch compile` drafts | Read-only default (`--yes` gate if sentinel activated) |
| **`chain-dispersion`** | SEC 10-K value-chain transmission & second-order laggard screen | 10-K supplier/customer/competitor & corporate stake graphs (`assets chain`), `pure` / `meaningful` theme purity (`assets profile`), peer comps (`assets comps`), quotes, flow, 13F holders, and filings | Strictly read-only |
| **`morning-desk-brief`** | Pre-market catalyst, smart-money & unlock brief | Personal watchlist tape, crypto CEX/Hyperliquid whale flows & liquidations, overnight 8-Ks (`formType == "8-K"`), non-plan Form 4 & Form 144 prints, KOL shifts, lockup/token unlocks, and macro docket | Strictly read-only |
| **`portfolio-watch`** | Recurring holdings companion with deduplicated alerts | Cold-start dossier & watchpoints per holding (`assets profile/financials/chain`, `market technicals/flow`, `smart holders/insiders`, `filings list`, `kol stances`); scheduled checks alert only when a position or watchpoint is touched | Strictly read-only against Cuebook (local state ledger) |

## Security and Auth

- **No silent CLI installation**: If `cbk` is missing or `< 0.3.0`, the agent displays `curl -fsSL <install_script_url> | sh` and waits for explicit user confirmation.
- **Zero-secret Split-Flow login**: `cbk auth login --no-wait --json` displays only `verificationUrl` and `userCode`; the user approves scopes at `/cli/auth` (and can activate Pro monthly/quarterly/annual plans with USDC/USDT stablecoins), after which `cbk auth login --complete --json` stores `0600` credentials locally.
- **Read-only default & `exit 10` write gate**: Every catalog method declares its `risk` level live in `/api/v1/cli/catalog`; read-only queries (`risk: "read"`) run normally, while any non-read method aborts with `exit 10` (`CONFIRMATION_REQUIRED`) unless `--yes` is passed after explicit user confirmation.

## Validate

Governance rules, channel invariants, and drift gates live in [ARCHITECTURE.md](ARCHITECTURE.md).

```bash
npm ci
npm run build:release
npm run check
```
