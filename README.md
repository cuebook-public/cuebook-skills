<p align="center">
  <a href="https://cuebook.app">
    <img
      src="https://cuebook.app/marketing/og-card.jpg"
      width="200"
      alt="Cuebook"
    />
  </a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">&#x7B80;&#x4F53;&#x4E2D;&#x6587;</a>
</p>

<h1 align="center">Cuebook Skills — institutional market intelligence for AI agents</h1>

<p align="center"><strong>Five high-signal Agent Skills powered by the thin dynamic Cuebook OpenCLI (`cbk`).</strong></p>

<p align="center">
  <a href="https://github.com/cuebook-public/cuebook-skills/releases/tag/v0.9.25"><img alt="Release v0.9.25" src="https://img.shields.io/badge/release-v0.9.25-F6C500?style=flat-square&labelColor=111111"></a>
  <a href="https://github.com/cuebook-public/cuebook-skills/actions/workflows/quality.yml"><img alt="Quality" src="https://github.com/cuebook-public/cuebook-skills/actions/workflows/quality.yml/badge.svg?branch=main"></a>
  <img alt="Node.js 22 or newer" src="https://img.shields.io/badge/Node.js-%E2%89%A522-3C873A?style=flat-square&labelColor=111111">
  <img alt="Five public skills" src="https://img.shields.io/badge/public_skills-5-4C6FFF?style=flat-square&labelColor=111111">
</p>

<p align="center">
  <strong>Works with</strong><br>
  <a href="plugins/cuebook/platforms/codex.md"><img alt="Codex" src="https://img.shields.io/badge/Codex-111111?style=flat-square"></a>
  <a href="plugins/cuebook/platforms/claude-code.md"><img alt="Claude Code" src="https://img.shields.io/badge/Claude_Code-D97757?style=flat-square"></a>
  <a href="plugins/cuebook/platforms/cursor.md"><img alt="Cursor" src="https://img.shields.io/badge/Cursor-111111?style=flat-square"></a>
  <a href="plugins/cuebook/platforms/hermes.md"><img alt="Hermes" src="https://img.shields.io/badge/Hermes-6D5CE7?style=flat-square"></a>
  <a href="plugins/cuebook/platforms/openclaw.md"><img alt="OpenClaw" src="https://img.shields.io/badge/OpenClaw-E85D3F?style=flat-square"></a>
  <a href="plugins/cuebook/platforms/generic-agent-skills.md"><img alt="Agent Skills" src="https://img.shields.io/badge/Agent_Skills-2B5B84?style=flat-square"></a>
</p>

<p align="center">
  <strong><a href="plugins/cuebook/INSTALL.md">Install with an AI agent</a></strong> ·
  <a href="plugins/cuebook/platforms/README.md">Choose a platform</a> ·
  <a href="https://github.com/cuebook-public/cuebook-cli">Cuebook CLI (`cbk`)</a>
</p>

---

Cuebook Skills connects AI coding and research agents to Cuebook's institutional market data, US equity/ETF options and short-selling intelligence, ETF flows, crypto perpetual derivatives and on-chain metrics, SEC financials, guidance, consensus estimates, and earnings call transcripts, 10-K value chains, US equity screening, peer comps, and Form D private companies, Form 4 / Form 144 / 13F and on-chain smart money, KOL track records, structured market opportunities, Polymarket odds, macro vintages and Fed nowcasts, personal watchlists, and watch sentinels through the thin zero-dependency Cuebook CLI (`cbk`).

## Five Public Skills, Clear Boundaries

| Skill | Purpose | Write Policy |
| --- | --- | --- |
| `query-cuebook` | Core OpenCLI entrypoint: readiness checks, live `/api/v1/cli/catalog` (`cbk schema --json`) capability discovery, `/tmp/*.json` large-payload handling, and `exit 10` write confirmation guardrails | Read-only default; `exit 10` `--yes` confirmation for any non-read catalog method |
| `variant-hunter` | Collides street/KOL consensus (`cbk pack +variant`, `cbk scout web`, `cbk kol stances`) against SEC XBRL financials (`cbk assets financials`), forward guidance & estimates (`cbk assets guidance`, `cbk assets estimates`), IPO/token supply & lockups (`cbk assets lockup`), US equity/ETF options & short interest (`cbk market options`, `cbk market short`), crypto derivatives & on-chain flows (`cbk market derivatives`, `cbk assets onchain`, `cbk smart onchain`), company filings & transcripts (`cbk filings list`, `cbk filings transcripts`), non-plan Form 4 / Form 144 prints, institutional flow, and Polymarket odds; outputs a citation-backed Variant View Desk Note with compiled `cbk watch compile` sentinel drafts | Read-only default (`exit 10` `--yes` gate if user activates sentinel) |
| `chain-dispersion` | Expands SEC 10-K verified customer/supplier/competitor & corporate stake graphs (`cbk assets chain`), verifies `pure` / `meaningful` theme purity via `cbk assets profile`, and screens lagging second-order peers via `cbk market quote`, `cbk assets comps`, `cbk market flow`, `cbk smart holders`, and `cbk filings list` | Strictly read-only |
| `morning-desk-brief` | Pre-market sweep across `cbk me watchlist`, `cbk market quote`, crypto CEX/Hyperliquid whale flows & overnight liquidations (`cbk smart onchain`, `cbk market derivatives`, `cbk assets onchain`), overnight 8-K disclosures from `cbk filings list` (`formType == "8-K"`), non-plan `cbk smart insiders` & `cbk smart form144`, `cbk kol shifts`, and `cbk calendar upcoming` / `cbk assets lockup` / `cbk calendar macro` | Strictly read-only |
| `portfolio-watch` | Holdings companion: the user states positions, a check frequency, and a delivery channel; a cold start explains where each position stands from `cbk assets profile` / `assets financials` / `assets chain`, `cbk market technicals` / `market flow`, `cbk smart holders` / `smart insiders`, `cbk filings list`, and `cbk kol stances` counts, and agrees on watchpoints; later checks compare new filings, insider trades, price and level moves, positioning shifts, macro prints, and budgeted `cbk scout cues` event coverage against that picture, alert only when something touches a position or watchpoint, and never repeat an item | Strictly read-only against Cuebook; local holdings, state cards, and seen ledger |

## Live Capability Discovery via `/api/v1/cli/catalog`

All domains, subcommands, parameter schemas, scopes, risk levels, and examples are published dynamically by the server at **`GET /api/v1/cli/catalog`** (public, unauthenticated, ETag-revalidated, versioned via `X-Cuebook-Schema-Version`):

- `cbk schema --json` — inspect all live domains and method schemas from `/api/v1/cli/catalog`
- `cbk schema <domain> --json` / `cbk schema <domain> <action> --json` — inspect a specific domain or method's exact flags, `requiredScopes`, `risk`, and `examples`
- `cbk tools list --json` — compact summary of available tools
- `cbk auth login` defaults to `--domain all` and supports least-privilege `--domain <domains>` or `--scope <scopes>` discovered from the live catalog.

## Quick Start

For Agent-led setup on any supported host, start with [INSTALL.md](plugins/cuebook/INSTALL.md).

### Claude Code

```bash
claude plugin marketplace add cuebook-public/cuebook-skills && claude plugin install cuebook@cuebook
```

### Codex

```bash
codex plugin marketplace add cuebook-public/cuebook-skills
codex plugin add cuebook@cuebook
```

For a reproducible frozen install, add `--ref v0.9.25` to the marketplace command.

### CLI Readiness & Zero-Secret Split-Flow Login

1. Check `PATH="$HOME/.local/bin:$PATH" cbk --version` (`>= 0.3.0`).
2. If `cbk` is missing or `< 0.3.0`, the agent never installs silently—it presents the official installer (`curl -fsSL https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh | sh`) and waits for one explicit user confirmation.
3. On `exit 2` (`CLI_AUTH_REQUIRED`), the agent runs `cbk auth login --no-wait --json`, displays **only** `verificationUrl` and `userCode` for the user to approve in their browser at `/cli/auth` (where Pro monthly/quarterly/annual subscriptions can also be activated with USDC/USDT stablecoins), and finalizes with `cbk auth login --complete --json` once confirmed.
4. All catalog methods declare their `risk` level live via `/api/v1/cli/catalog`; read-only queries (`risk: "read"`) are the default, while any non-read method aborts with `exit 10` (`CONFIRMATION_REQUIRED`) unless `--yes` is supplied after explicit user confirmation.

## Platform Support

| Host | Distribution | Surface | Guide |
| --- | --- | --- | --- |
| **Codex app & CLI** | Cuebook Plugin (`plugins/runtime/cuebook`) | 5 Skills + `cbk` | [Codex](plugins/cuebook/platforms/codex.md) |
| **Claude Code** | Native Claude Code marketplace | 5 Skills + `cbk` | [Claude Code](plugins/cuebook/platforms/claude-code.md) |
| **Cursor** | Built `skills/` bundles | 5 Skills + `cbk` | [Cursor](plugins/cuebook/platforms/cursor.md) |
| **Hermes Agent** | Verified well-known `skills/index.json` | 5 Skills + `cbk` | [Hermes](plugins/cuebook/platforms/hermes.md) |
| **OpenClaw** | Codex-compatible `plugins/runtime/cuebook` | 5 Skills + `cbk` | [OpenClaw](plugins/cuebook/platforms/openclaw.md) |
| **Generic Agent Skills** | Built `skills/` bundles | 5 Skills + `cbk` | [Generic](plugins/cuebook/platforms/generic-agent-skills.md) |

## Development & Release Discipline

```bash
npm ci
npm run distribution:development # switch branch to development channel
npm run distribution:production  # main -> https://cuebook.app
npm run check
```

Prepare a versioned release without committing, tagging, or pushing:

```bash
npm run release:prepare -- 0.9.25 \
  --date 2026-12-15 \
  --codex-build 20260801065841

npm run release:verify
```

Never commit API keys, `cbk_at_*` / `cbk_rt_*` / `cbk_pat_*` tokens, or user credentials.
