<p align="center">
  <img src="assets/icon.png" width="112" height="112" alt="Cuebook logo">
</p>

<h1 align="center">Cuebook OpenCLI Plugin</h1>

<p align="center"><strong>Institutional market intelligence, variant perception, supply-chain dispersion, and morning desk briefs via the thin dynamic Cuebook CLI (`cbk`).</strong></p>

<p align="center">
  <img alt="Four public skills" src="https://img.shields.io/badge/public_skills-4-4C6FFF?style=flat-square&labelColor=111111">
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

The Cuebook Plugin packages four high-signal Agent Skills backed by the zero-dependency Cuebook CLI (`cbk >= 0.2.0`). All legacy remote `/mcp` connectors and browser-rendering dependencies have been retired in favor of deterministic OpenCLI commands, fine-grained 11-scope authorization, Split-Flow device login, and fail-closed write confirmation.

## Install

Start from the canonical [AI-agent installation entrypoint](INSTALL.md), or install directly on Codex / Claude Code:

```bash
# Codex
codex plugin marketplace add cuebook-public/cuebook-skills
codex plugin add cuebook@cuebook

# Claude Code
claude plugin marketplace add cuebook-public/cuebook-skills && claude plugin install cuebook@cuebook
```

Pin `--ref v0.9.23` when you want an immutable release tag; the default `main` branch tracks stable production releases (`https://cuebook.app`), while non-production checkouts read `web_origin` from `distribution-channel-v1.json` and pass `--server <web_origin>`.

## Public Skills

| Skill | Responsibility | Write Boundary |
| --- | --- | --- |
| `query-cuebook` | Core OpenCLI entrypoint: readiness checks, dynamic `cbk schema` discovery, `/tmp/*.json` large-output handling, 10-domain research, and `exit 10` gated watch management | Read-only by default; `watch create/stop` requires explicit user confirmation + `--yes` |
| `variant-hunter` | Collides street/KOL consensus (`pack +variant`, `scout web`, `kol stances`) against SEC EDGAR scans, Form 4 non-plan trades, flow, and Polymarket odds; compiles a `cbk watch compile` kill switch | Read-only by default |
| `chain-dispersion` | Expands SEC 10-K `cbk assets chain` relationships, verifies `pure` / `meaningful` theme purity via `cbk assets profile`, and screens lagging second-order peers with `market quote`, `market flow`, and `smart holders` | Strictly read-only |
| `morning-desk-brief` | Pre-market sweep across `me watchlist`, `market quote`, overnight 8-K disclosures from `filings list` (`formType == "8-K"`), non-plan `smart insiders`, `kol shifts`, and `calendar upcoming` / `calendar macro` | Strictly read-only |

## Security and Auth

- **No silent CLI installation**: If `cbk` is missing or `< 0.2.0`, the agent displays `curl -fsSL <install_script_url> | sh` and waits for explicit user confirmation.
- **Zero-secret Split-Flow login**: `cbk auth login --no-wait --json` displays only `verificationUrl` and `userCode`; the user approves any subset of the 11 `CLI_SCOPES` (and can pay for Pro monthly/quarterly/annual access with USDC/USDT stablecoins on `/cli/auth`), after which `cbk auth login --complete --json` stores `0600` credentials locally.
- **Fail-closed writes**: `cbk watch create` and `cbk watch stop` return `exit 10` (`CONFIRMATION_REQUIRED`) without `--yes` and are never auto-retried on network or auth errors.

## Architecture

Governance rules, channel invariants, and drift gates live in [ARCHITECTURE.md](ARCHITECTURE.md).

## Validate

```bash
npm ci
npm run build:release
npm run check
```
