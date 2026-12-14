<p align="center">
  <a href="https://cuebook.app">
    <img
      src="https://raw.githubusercontent.com/cuebook-public/cuebook-cli/main/assets/cuebook-cli-logo.png"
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
  <a href="https://github.com/cuebook-public/cuebook-skills/releases/tag/v0.9.23"><img alt="Release v0.9.23" src="https://img.shields.io/badge/release-v0.9.23-F6C500?style=flat-square&labelColor=111111"></a>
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

Cuebook Skills connects AI coding and research agents to Cuebook's institutional market data, company filing announcements, 10-K value chains, Form 4 / 13F smart money, KOL track records, Polymarket odds, and personal watchlists through the thin zero-dependency Cuebook CLI (`cbk`).

## Five Public Skills, Clear Boundaries

| Skill | Purpose | Write Policy |
| --- | --- | --- |
| `query-cuebook` | Core OpenCLI entrypoint: readiness checks, dynamic `cbk schema [domain]` inspection, `/tmp/*.json` large-payload handling, and 10-domain OpenCLI routing (34 read-only methods + 2 `exit 10` confirmation-gated `watch:write` methods) | Read-only default; `exit 10` `--yes` confirmation for `watch:write` |
| `variant-hunter` | Collides street/KOL consensus (`cbk pack +variant`, `cbk scout web`, `cbk kol stances`) against SEC XBRL financials (`cbk assets financials`), IPO/token supply & lockups (`cbk assets lockup`), company filings (`cbk filings list`), non-plan Form 4 trades, institutional flow, and Polymarket odds; outputs a citation-backed Variant View Desk Note with compiled `cbk watch compile` sentinel drafts | Read-only default (`exit 10` `--yes` gate if user activates sentinel) |
| `chain-dispersion` | Expands SEC 10-K verified customer/supplier/competitor graphs (`cbk assets chain`), verifies `pure` / `meaningful` theme purity via `cbk assets profile`, and screens lagging second-order peers via `cbk market quote`, `cbk market flow`, `cbk smart holders`, and `cbk filings list` | Strictly read-only |
| `morning-desk-brief` | Pre-market sweep across `cbk me watchlist`, `cbk market quote`, overnight 8-K disclosures from `cbk filings list` (`formType == "8-K"`), non-plan `cbk smart insiders`, `cbk kol shifts`, and `cbk calendar upcoming` / `cbk assets lockup` / `cbk calendar macro` | Strictly read-only |
| `portfolio-watch` | Holdings companion: the user states positions, a check frequency, and a delivery channel; a cold start explains where each position stands from `cbk assets profile` / `assets financials` / `assets chain`, `cbk market technicals` / `market flow`, `cbk smart holders` / `smart insiders`, `cbk filings list`, and `cbk kol stances` counts, and agrees on watchpoints; later checks compare new filings, insider trades, price and level moves, positioning shifts, macro prints, and budgeted `cbk scout cues` event coverage against that picture, alert only when something touches a position or watchpoint, and never repeat an item | Strictly read-only against Cuebook; local holdings, state cards, and seen ledger |

## 11 `CLI_SCOPES` Across 10 Domains

`cbk auth login` defaults to `--domain all` and supports least-privilege `--domain <domains>` or `--scope <scopes>`:

- `market:read` (`market`): quotes, candles, technicals, capital flow, market overview
- `assets:read` (`assets`): symbol search, profile & financials, 10-K value-chain graph, asset discussion, IPO lockup & token unlock schedules
- `filings:read` (`filings`): company announcements and SEC filing metadata (`cbk filings list`)
- `smart:read` (`smart`): 13F holders, non-plan Form 4 insiders, Congress trades, person wealth
- `kol:read` (`kol`): bull/bear stances, stance reversals, settled channel track records
- `scout:read` (`scout`): hot event clusters, Cue stream, external web search, Polymarket odds
- `calendar:read` (`calendar`): upcoming corporate/unlock catalysts, IPO calendar, and macro releases
- `pack:read` (`pack`): composite `+ticker` (with `lockupOverview`), `+story`, and `+variant` research dossiers
- `me:read` (`me`): personal following, watchlist, and saved Cues
- `watch:read` & `watch:write` (`watch`): read-only natural-language watch rule compiler & watch list (`watch:read`), plus confirmation-gated sentinel create & stop (`watch:write`, `exit 10` without `--yes`)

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

For a reproducible frozen install, add `--ref v0.9.23` to the marketplace command.

### CLI Readiness & Zero-Secret Split-Flow Login

1. Check `PATH="$HOME/.local/bin:$PATH" cbk --version` (`>= 0.3.0`).
2. If `cbk` is missing or `< 0.3.0`, the agent never installs silently—it presents the official installer (`curl -fsSL https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh | sh`) and waits for one explicit user confirmation.
3. On `exit 2` (`CLI_AUTH_REQUIRED`), the agent runs `cbk auth login --no-wait --json`, displays **only** `verificationUrl` and `userCode` for the user to approve in their browser at `/cli/auth` (where Pro monthly/quarterly/annual subscriptions can also be activated with USDC/USDT stablecoins), and finalizes with `cbk auth login --complete --json` once confirmed.
4. 34 of the 36 catalog methods across the 10 domains are strictly read-only (`:read` scopes only), while the 2 `watch:write` methods (`cbk watch create`, `cbk watch stop`) abort with `exit 10` (`CONFIRMATION_REQUIRED`) unless `--yes` is supplied after explicit user confirmation.

## Platform Support

| Host | Distribution | Surface | Guide |
| --- | --- | --- | --- |
| **Codex app & CLI** | Cuebook Plugin (`plugins/runtime/cuebook`) | 4 Skills + `cbk` | [Codex](plugins/cuebook/platforms/codex.md) |
| **Claude Code** | Native Claude Code marketplace | 4 Skills + `cbk` | [Claude Code](plugins/cuebook/platforms/claude-code.md) |
| **Cursor** | Built `skills/` bundles | 4 Skills + `cbk` | [Cursor](plugins/cuebook/platforms/cursor.md) |
| **Hermes Agent** | Verified well-known `skills/index.json` | 4 Skills + `cbk` | [Hermes](plugins/cuebook/platforms/hermes.md) |
| **OpenClaw** | Codex-compatible `plugins/runtime/cuebook` | 4 Skills + `cbk` | [OpenClaw](plugins/cuebook/platforms/openclaw.md) |
| **Generic Agent Skills** | Built `skills/` bundles | 4 Skills + `cbk` | [Generic](plugins/cuebook/platforms/generic-agent-skills.md) |

## Development & Release Discipline

```bash
npm ci
npm run distribution:development # switch branch to development channel
npm run distribution:production  # main -> https://cuebook.app
npm run check
```

Prepare a versioned release without committing, tagging, or pushing:

```bash
npm run release:prepare -- 0.9.23 \
  --date 2026-08-01 \
  --codex-build 20260801065841

npm run release:verify
```

Never commit API keys, `cbk_at_*` / `cbk_rt_*` / `cbk_pat_*` tokens, or user credentials.
