<p align="center">
  <a href="https://cuebook.app">
    <img
      src="https://cuebook.app/marketing/og-card.jpg"
      width="720"
      alt="Cuebook — Every trade starts with a Cue"
    />
  </a>
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">&#x7B80;&#x4F53;&#x4E2D;&#x6587;</a>
</p>

<h1 align="center">Cuebook Skills</h1>

<p align="center">
  <strong>Institutional market intelligence workflows for AI coding and research agents.</strong><br/>
  Five self-contained Agent Skills powered by the zero-dependency Cuebook OpenCLI (<code>cbk</code>)
</p>

<p align="center">
  <a href="https://github.com/cuebook-public/cuebook-skills/releases/tag/v0.9.25"><img alt="Release v0.9.25" src="https://img.shields.io/badge/release-v0.9.25-F6C500?style=flat-square&amp;labelColor=111111" /></a>
  <a href="https://github.com/cuebook-public/cuebook-skills/actions/workflows/quality.yml"><img alt="Quality" src="https://img.shields.io/github/actions/workflow/status/cuebook-public/cuebook-skills/quality.yml?branch=main&amp;style=flat-square&amp;label=quality&amp;labelColor=111111" /></a>
  <img alt="Five public skills" src="https://img.shields.io/badge/public_skills-5-4C6FFF?style=flat-square&amp;labelColor=111111" />
  <img alt="Node.js 22 or newer" src="https://img.shields.io/badge/Node.js-%E2%89%A522-3C873A?style=flat-square&amp;labelColor=111111" />
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-111111?style=flat-square" /></a>
</p>

<p align="center">
  <strong>Works with</strong><br/>
  <a href="plugins/cuebook/platforms/codex.md"><img alt="Codex" src="https://img.shields.io/badge/Codex-111111?style=flat-square" /></a>
  <a href="plugins/cuebook/platforms/claude-code.md"><img alt="Claude Code" src="https://img.shields.io/badge/Claude_Code-D97757?style=flat-square" /></a>
  <a href="plugins/cuebook/platforms/cursor.md"><img alt="Cursor" src="https://img.shields.io/badge/Cursor-111111?style=flat-square" /></a>
  <a href="plugins/cuebook/platforms/hermes.md"><img alt="Hermes" src="https://img.shields.io/badge/Hermes-6D5CE7?style=flat-square" /></a>
  <a href="plugins/cuebook/platforms/openclaw.md"><img alt="OpenClaw" src="https://img.shields.io/badge/OpenClaw-E85D3F?style=flat-square" /></a>
  <a href="plugins/cuebook/platforms/generic-agent-skills.md"><img alt="Agent Skills" src="https://img.shields.io/badge/Agent_Skills-2B5B84?style=flat-square" /></a>
</p>

<p align="center">
  <a href="plugins/cuebook/INSTALL.md"><strong>Install with an AI Agent</strong></a> ·
  <a href="#five-public-skills">Five Skills</a> ·
  <a href="#opencli-data-surface">Data Surface</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#platform-support">Platforms</a> ·
  <a href="https://github.com/cuebook-public/cuebook-cli">Cuebook CLI (<code>cbk</code>)</a>
</p>

---

Cuebook Skills equips AI agents with citation-backed financial research workflows built on top of the thin dynamic [Cuebook CLI (`cbk`)](https://github.com/cuebook-public/cuebook-cli). All legacy remote `/mcp` connectors and browser-rendering dependencies are retired in favor of deterministic local CLI calls, Split-Flow device login, and confirmation-gated writes.

## Five Public Skills

| Skill | Workflow | Core Signals & Inputs | Write Policy |
| --- | --- | --- | --- |
| **`query-cuebook`** | General OpenCLI entrypoint & capability router | Readiness checks, live `/api/v1/cli/catalog` (`cbk schema --json`) discovery across all 10 domains, and `/tmp/*.json` payload handling | Read-only default; `exit 10` `--yes` gate on writes |
| **`variant-hunter`** | Consensus vs. primary-fact Variant View Desk Note | Street/KOL baseline (`pack +variant`, `scout web`, `kol stances`) vs. SEC financials, guidance & estimates, IPO/token lockups, equity/ETF options & short interest, crypto derivatives & on-chain flows, transcripts, Form 4/144, and Polymarket odds + `watch compile` drafts | Read-only default (`--yes` gate if sentinel activated) |
| **`chain-dispersion`** | SEC 10-K value-chain transmission & second-order laggard screen | 10-K supplier, customer, competitor & corporate stake graphs (`assets chain`), `pure` / `meaningful` theme purity (`assets profile`), peer comps (`assets comps`), real-time quotes, flow, 13F holders, and filings | Strictly read-only |
| **`morning-desk-brief`** | Three-minute pre-market catalyst, smart-money & unlock brief | Personal watchlist tape, crypto CEX/Hyperliquid whale flows & overnight liquidations, overnight 8-Ks (`formType == "8-K"`), non-plan Form 4 & Form 144 prints, KOL shifts, 7-day lockup/token unlocks, and macro docket | Strictly read-only |
| **`portfolio-watch`** | Recurring holdings companion with deduplicated alerts | Cold-start dossier & agreed watchpoints per position (`assets profile/financials/chain`, `market technicals/flow`, `smart holders/insiders`, `filings list`, `kol stances`); scheduled checks alert in chat, Telegram, or WhatsApp only when a holding or watchpoint is touched | Strictly read-only against Cuebook (local state ledger) |

---

## OpenCLI Data Surface

All domains, subcommands, parameter schemas, scopes, and risk levels are served live at **`GET /api/v1/cli/catalog`** (`X-Cuebook-Schema-Version`, ETag-revalidated) and inspected via `cbk schema --json`:

| Research Pillar | Live `cbk` Capabilities |
| --- | --- |
| **Markets & Microstructure** | US equity & crypto quotes/candles, technical structure, active flow, US equity/ETF options & GEX walls, short interest & FTDs, ETF & spot crypto ETF flows, crypto perp OI/funding/liquidations, and multi-factor US equity screening |
| **Fundamentals, Filings & Chains** | SEC XBRL financials, forward guidance, consensus revision curves, segmented earnings call transcripts, 10-K supply chains & corporate stakes, peer valuation comps, SEC Form D private companies, and IPO/token lockup schedules |
| **Smart Money, KOLs & Opportunities** | 13F institutional holders, non-plan Form 4 trades, Form 144 proposed sales, congressional trades, CEX reserves & Hyperliquid whales, KOL win rates & reversals, structured market opportunities (`intuition`, `clues`, `consensus`), and Polymarket odds |
| **Catalysts, Macro & Sentinels** | Earnings, lockups/unlocks, splits, dividends, FDA & corporate events (with option-implied `expectedMove`), US IPO schedules, ALFRED macro vintages, Fed GDP/inflation nowcasts, personal watchlists, and compiled watch sentinels |

---

## Quick Start

For agent-led setup on any supported host, hand your agent [INSTALL.md](plugins/cuebook/INSTALL.md).

### Claude Code

```bash
claude plugin marketplace add cuebook-public/cuebook-skills && claude plugin install cuebook@cuebook
```

### Codex

```bash
codex plugin marketplace add cuebook-public/cuebook-skills
codex plugin add cuebook@cuebook
```

Pin `--ref v0.9.25` on the marketplace command when you need an immutable release snapshot.

### CLI Readiness & Zero-Secret Split-Flow Auth

1. **Consent-gated CLI install**: Agents check `PATH="$HOME/.local/bin:$PATH" cbk --version` (`>= 0.3.0`). If missing or outdated, the agent never installs silently—it presents `curl -fsSL https://github.com/cuebook-public/cuebook-cli/releases/latest/download/install.sh | sh` and waits for explicit user confirmation.
2. **Zero-secret Split-Flow login**: On `exit 2` (`CLI_AUTH_REQUIRED`), the agent runs `cbk auth login --no-wait --json`, shares **only** `verificationUrl` and `userCode` for browser approval at `https://cuebook.app/cli/auth` (where Pro monthly/quarterly/annual plans can also be activated with USDC/USDT stablecoins), and completes exchange via `cbk auth login --complete --json`.
3. **Fail-closed `exit 10` write gate**: Every method declares its `risk` level in `/api/v1/cli/catalog`. Read-only calls (`risk: "read"`) run normally; any non-read method aborts locally with `exit 10` (`CONFIRMATION_REQUIRED`) unless `--yes` is passed after explicit user confirmation.

---

## Platform Support

| Host | Distribution | Surface | Guide |
| --- | --- | --- | --- |
| **Codex app & CLI** | Cuebook Plugin (`plugins/runtime/cuebook`) | 5 Skills + `cbk` | [Codex](plugins/cuebook/platforms/codex.md) |
| **Claude Code** | Native Claude Code marketplace | 5 Skills + `cbk` | [Claude Code](plugins/cuebook/platforms/claude-code.md) |
| **Cursor** | Built `skills/` bundles | 5 Skills + `cbk` | [Cursor](plugins/cuebook/platforms/cursor.md) |
| **Hermes Agent** | Verified well-known `skills/index.json` | 5 Skills + `cbk` | [Hermes](plugins/cuebook/platforms/hermes.md) |
| **OpenClaw** | Codex-compatible `plugins/runtime/cuebook` | 5 Skills + `cbk` | [OpenClaw](plugins/cuebook/platforms/openclaw.md) |
| **Generic Agent Skills** | Built `skills/` bundles | 5 Skills + `cbk` | [Generic](plugins/cuebook/platforms/generic-agent-skills.md) |

---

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

## License

MIT License — see [LICENSE](LICENSE).
