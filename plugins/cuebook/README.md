<p align="center">
  <img src="assets/icon.png" width="112" height="112" alt="Cuebook logo">
</p>

<h1 align="center">Cuebook OpenCLI Plugin</h1>

<p align="center"><strong>Institutional market intelligence, variant perception, supply-chain dispersion, morning desk briefs, and portfolio holdings monitoring via the thin dynamic Cuebook CLI (`cbk`).</strong></p>

<p align="center">
  <img alt="Five public skills" src="https://img.shields.io/badge/public_skills-5-4C6FFF?style=flat-square&labelColor=111111">
  <img alt="Node.js 22 or newer" src="https://img.shields.io/badge/Node.js-%E2%89%A522-3C873A?style=flat-square&labelColor=111111">
</p>

<p align="center">
  <strong><a href="INSTALL.md">Install with an AI agent</a></strong> ·
  <a href="#install">Install</a> ·
  <a href="#public-skills">Public Skills</a> ·
  <a href="#security-and-auth">Security &amp; Auth</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#validate">Validate</a>
</p>

---

The Cuebook Plugin packages five high-signal Agent Skills backed by the zero-dependency Cuebook CLI (`cbk >= 0.3.0`). All legacy remote `/mcp` connectors and browser-rendering dependencies have been retired in favor of deterministic OpenCLI commands discovered live from `/api/v1/cli/catalog`, fine-grained scope authorization, and Split-Flow device login.

## Install

Start from the canonical [AI-agent installation entrypoint](INSTALL.md), or install directly on Codex / Claude Code:

```bash
# Codex
codex plugin marketplace add cuebook-public/cuebook-skills
codex plugin add cuebook@cuebook

# Claude Code
claude plugin marketplace add cuebook-public/cuebook-skills && claude plugin install cuebook@cuebook
```

Pin `--ref v0.9.25` when you want an immutable release tag; the default `main` branch tracks stable production releases (`https://cuebook.app`), while non-production checkouts read `web_origin` from `distribution-channel-v1.json` and pass `--server <web_origin>`.

## Public Skills

| Skill | Responsibility | Write Boundary |
| --- | --- | --- |
| `query-cuebook` | Core OpenCLI entrypoint: readiness checks, live `/api/v1/cli/catalog` (`cbk schema --json`) capability discovery, `/tmp/*.json` large-output handling, and `exit 10` write confirmation guardrails | Read-only default; `exit 10` `--yes` confirmation for any non-read catalog method |
| `variant-hunter` | Collides street/KOL consensus (`pack +variant`, `scout web`, `kol stances`) against SEC XBRL financials (`assets financials`), guidance & estimates (`assets guidance`, `assets estimates`), IPO/token supply & lockups (`assets lockup`), US equity/ETF options & short interest (`market options`, `market short`), crypto derivatives & on-chain flows (`market derivatives`, `assets onchain`, `smart onchain`), company filings & transcripts (`filings list`, `filings transcripts`), Form 4 / Form 144 non-plan prints, flow, and Polymarket odds, plus read-only `cbk watch compile` sentinel drafts | Read-only default (`exit 10` `--yes` gate if user activates watch sentinel) |
| `chain-dispersion` | Expands SEC 10-K `cbk assets chain` relationships (including corporate equity stakes), verifies `pure` / `meaningful` theme purity via `cbk assets profile`, and screens lagging second-order peers with `market quote`, `assets comps`, `market flow`, `smart holders`, and `filings list` | Strictly read-only |
| `morning-desk-brief` | Pre-market sweep across `me watchlist`, `market quote`, crypto CEX/Hyperliquid whale flows & overnight liquidations (`smart onchain`, `market derivatives`, `assets onchain`), overnight 8-K disclosures from `filings list` (`formType == "8-K"`), non-plan `smart insiders` & `smart form144`, `kol shifts`, and `calendar upcoming` / `assets lockup` / `calendar macro` | Strictly read-only |
| `portfolio-watch` | Holdings companion: the user states positions, a check frequency, and a delivery channel; a cold start explains where each position stands from `assets profile` / `assets financials` / `assets chain`, `market technicals` / `market flow`, `smart holders` / `smart insiders`, `filings list`, and `kol stances` counts, and agrees on watchpoints; later checks compare new filings, insider trades, price and level moves, positioning shifts, macro prints, and budgeted `scout cues` event coverage against that picture, alert only when something touches a position or watchpoint, and never repeat an item | Strictly read-only against Cuebook; local holdings, state cards, and seen ledger |

## Security and Auth

- **No silent CLI installation**: If `cbk` is missing or `< 0.3.0`, the agent displays `curl -fsSL <install_script_url> | sh` and waits for explicit user confirmation.
- **Zero-secret Split-Flow login**: `cbk auth login --no-wait --json` displays only `verificationUrl` and `userCode`; the user approves any subset of scopes discovered from `/api/v1/cli/catalog` (and can pay for Pro monthly/quarterly/annual access with USDC/USDT stablecoins on `/cli/auth`), after which `cbk auth login --complete --json` stores `0600` credentials locally.
- **Read-only default & `exit 10` write gate**: Every catalog method declares its `risk` level live in `/api/v1/cli/catalog`; read-only queries (`risk: "read"`) are the default, while any non-read method aborts with `exit 10` (`CONFIRMATION_REQUIRED`) unless `--yes` is passed after explicit user confirmation.

## Architecture

Governance rules, channel invariants, and drift gates live in [ARCHITECTURE.md](ARCHITECTURE.md).

## Validate

```bash
npm ci
npm run build:release
npm run check
```
