---
name: variant-hunter
description: Institutional variant-perception research workflow via Cuebook OpenCLI (cbk). Maps street and KOL consensus first, then collides it against company filing announcements, non-plan Form 4 insider prints, institutional capital flow, and Polymarket odds to deliver a citation-backed Variant View Desk Note with manual falsification checkpoints.
license: Proprietary. Cuebook official Agent Skill; see the repository README for terms.
compatibility: Requires POSIX shell, curl, and Node.js 20+ with Cuebook CLI (cbk >= 0.2.0). Strictly read-only workflow; never installs cbk or approves auth without explicit user confirmation.
---

# Variant Hunter (Consensus vs Primary-Fact Desk Note)

Surface institutional-grade variant perceptions where priced-in street consensus diverges from primary regulatory filings, real-money insider behavior, institutional flow, or prediction-market pricing.

## 1. Channel & Readiness Gate

Read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json` first:

1. **Channel bucket**: When `channel === "development"`, export `CUEBOOK_SERVER_URL="https://cuebook.xyz"` or append `--server https://cuebook.xyz` to **every** `cbk` command (`whoami`, `auth login --no-wait`, `auth login --complete`, `schema`, and all domain calls). Always prefix commands with `PATH="$HOME/.local/bin:$PATH"`.
2. **CLI version check**: Run `PATH="$HOME/.local/bin:$PATH" cbk --version`. If `cbk` is absent or `< 0.2.0`, **never auto-install silently**—display `curl -fsSL <install_script_url> | sh` from `assets/plugin/distribution-channel-v1.json`, obtain one explicit user confirmation, and then install.
3. **Auth vs subscription check**: Run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json [--server https://cuebook.xyz]`.
   - **Not logged in (`exit 2`: `CLI_AUTH_REQUIRED` / `ACCESS_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED`)**: Run zero-secret Split-Flow login with matching server flags on both steps:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json --domain pack,scout,kol,assets,filings,smart,market,calendar [--server https://cuebook.xyz]
     # Present ONLY verificationUrl and userCode; after user confirms browser approval:
     PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server https://cuebook.xyz]
     ```
   - **Logged in, subscription needed (`whoami` exits `0` with `data.accessTier === "none"`, or a command exits `2` with `SUBSCRIPTION_REQUIRED`)**: Do **not** rerun `cbk auth login`. Direct the user to `<web_origin>/cli/auth` to activate Pro membership with USDC/USDT stablecoins (monthly/quarterly/annual); once paid, re-verify `cbk whoami --json [--server https://cuebook.xyz]` and proceed.
   - **Scope step-up (`INSUFFICIENT_SCOPE`)**: Run `cbk auth login --no-wait --scope <s1,s2> --json [--server https://cuebook.xyz]` -> user approval -> `cbk auth login --complete --json [--server https://cuebook.xyz]`.
4. If any flag is uncertain, inspect `PATH="$HOME/.local/bin:$PATH" cbk schema [domain] --json [--server https://cuebook.xyz]`. Named `string_array` flags (`--tickers`, `--domains`) always use comma-separated values with no spaces.

## 2. Four-Step Variant Hunting Workflow

Redirect multi-source JSON outputs to `/tmp/cbk-variant-*.json` and inspect them selectively with `jq` or `node -e` so large filing excerpts never flood context.

### Step 1: Frame the Priced-In Consensus
Establish what the market and vocal commentators currently believe before hunting for cracks:
```bash
PATH="$HOME/.local/bin:$PATH" cbk pack +variant "<thesis_or_debate>" --tickers <T1,T2> --json [--server https://cuebook.xyz] > /tmp/cbk-variant-pack.json
PATH="$HOME/.local/bin:$PATH" cbk scout web "<ticker_or_theme> consensus expectations" --json [--server https://cuebook.xyz] > /tmp/cbk-variant-web.json
PATH="$HOME/.local/bin:$PATH" cbk kol stances <PRIMARY_TICKER> --limit 10 --json [--server https://cuebook.xyz] > /tmp/cbk-variant-kol.json
```
Optionally add `cbk kol shifts --sym <PRIMARY_TICKER> --limit 10 --json` to spot early defections among tracked commentators.

### Step 2: Collide Consensus Against Primary Hard Facts
Test every consensus assumption against standardized SEC XBRL financials, recent corporate filings, non-routine insider money, institutional tape, and live odds:
```bash
# First-stop financial verification: decompose operating income/OPM vs non-operating gains/losses, R&D, OCF/CapEx/FCF shifts, cash & debt, and recent earnings consensus comparisons
PATH="$HOME/.local/bin:$PATH" cbk assets financials <PRIMARY_TICKER> --limit 8 --json [--server https://cuebook.xyz] > /tmp/cbk-variant-financials.json

# Recent company announcements & SEC filings (filter by formType e.g. "8-K"/"10-K"/"10-Q" in JSON; never pass form types to --kind)
PATH="$HOME/.local/bin:$PATH" cbk filings list <PRIMARY_TICKER> --limit 10 --json [--server https://cuebook.xyz] > /tmp/cbk-variant-filings.json

# Open-market (non-10b5-1) executive transactions & 13F positioning (defaults to all Form 4 including linked dual-class shares; pass --non-plan-only to isolate discretionary trades)
PATH="$HOME/.local/bin:$PATH" cbk smart insiders <PRIMARY_TICKER> --non-plan-only --limit 15 --json [--server https://cuebook.xyz] > /tmp/cbk-variant-insiders.json

# Institutional order flow, current quote context, and prediction-market pricing
PATH="$HOME/.local/bin:$PATH" cbk market flow <PRIMARY_TICKER> --json [--server https://cuebook.xyz] > /tmp/cbk-variant-flow.json
PATH="$HOME/.local/bin:$PATH" cbk scout odds "<macro_or_catalyst_topic>" --json [--server https://cuebook.xyz] > /tmp/cbk-variant-odds.json
PATH="$HOME/.local/bin:$PATH" cbk calendar upcoming --tickers <PRIMARY_TICKER> --days 30 --limit 10 --json [--server https://cuebook.xyz] > /tmp/cbk-variant-cal.json
```

### Step 3: Define Objective Falsification & Manual Review Checkpoints
Every credible variant thesis needs explicit, dated conditions that prove it wrong. Derive concrete **Manual Falsification Checkpoints** from `calendar upcoming`, `assets financials`, `filings list`, `smart insiders`, `market flow`, and `scout odds`:
- State the exact observable trigger (e.g. next earnings release date, OPM or CapEx/FCF inflection in `assets financials`, `8-K` / `10-Q` disclosure threshold, discretionary insider cluster reversal, sustained flow flip, or prediction-market repricing) and the follow-up read-only `cbk` command to re-verify it.
- Keep the entire workflow strictly **read-only**.

### Step 4: Synthesize the Variant View Desk Note
Follow [Variant Note Rubric](references/variant-note-rubric.md) to deliver a tight, institutional-grade note:
1. **Executive Variant Call**: One-paragraph statement of where consensus is anchored vs what primary evidence shows.
2. **Consensus vs Fact Collision Table**: Side-by-side rows pairing each consensus claim with primary counter-evidence (`assets financials`, `filings list`, `smart insiders`, `market flow`, `scout odds`) and exact `citations` (`sourceId`, `occurredAtUtc`, `tradingDateEt`, `sourceUrl`).
3. **Catalyst Window & Asymmetry**: Dated upcoming events from `calendar upcoming` that force the market to re-price the gap.
4. **Manual Falsification Checkpoints**: Concrete, observable invalidation conditions and scheduled review dates so the thesis never turns into unfalsifiable conviction.

If primary evidence actually **confirms** consensus instead of contradicting it, say so plainly—never manufacture a fake contrarian angle when the data agrees with the street.
