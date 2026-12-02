---
name: variant-hunter
description: Institutional variant-perception research workflow via Cuebook OpenCLI (cbk). Maps street and KOL consensus first, then collides it against SEC EDGAR filings, non-plan Form 4 insider prints, institutional capital flow, and Polymarket odds to deliver a citation-backed Variant View Desk Note with a compiled cbk watch kill switch.
license: Proprietary. Cuebook official Agent Skill; see the repository README for terms.
compatibility: Requires POSIX shell, curl, and Node.js 20+ with Cuebook CLI (cbk >= 0.2.0). Read-only by default; watch creation requires explicit user confirmation after exit-10 preview.
---

# Variant Hunter (Consensus vs Primary-Fact Desk Note)

Surface institutional-grade variant perceptions where priced-in street consensus diverges from primary regulatory filings, real-money insider behavior, institutional flow, or prediction-market pricing.

## 1. Channel & Readiness Gate

Read `assets/plugin/distribution-channel-v1.json` and `assets/plugin/runtime-compatibility-v1.json` first:

1. **Channel flag**: When `channel === "development"`, append `--server https://cuebook.xyz` to **every** `cbk` command. Always prefix commands with `PATH="$HOME/.local/bin:$PATH"`.
2. **CLI version check**: Run `PATH="$HOME/.local/bin:$PATH" cbk --version`. If `cbk` is absent or `< 0.2.0`, **never auto-install silently**—display `curl -fsSL <install_script_url> | sh` from `assets/plugin/distribution-channel-v1.json`, obtain one explicit user confirmation, and then install.
3. **Auth & entitlement check**: Run `PATH="$HOME/.local/bin:$PATH" cbk whoami --json [--server https://cuebook.xyz]`.
   - On `exit 2` (`CLI_AUTH_REQUIRED` or `INSUFFICIENT_SCOPE`), run zero-secret Split-Flow login:
     ```bash
     PATH="$HOME/.local/bin:$PATH" cbk auth login --no-wait --json --domain pack,scout,kol,filings,smart,market,calendar,watch [--server https://cuebook.xyz]
     ```
     Present **only** `verificationUrl` and `userCode` to the user (note that Pro monthly/quarterly/annual subscription can be activated with USDC/USDT on the same `/cli/auth` page if `SUBSCRIPTION_REQUIRED`). After the user confirms approval, finalize with `PATH="$HOME/.local/bin:$PATH" cbk auth login --complete --json [--server https://cuebook.xyz]`.
4. If any flag is uncertain, inspect `PATH="$HOME/.local/bin:$PATH" cbk schema [domain] --json [--server https://cuebook.xyz]`.

## 2. Four-Step Variant Hunting Workflow

Redirect multi-source JSON outputs to `/tmp/cbk-variant-*.json` and inspect them selectively with `jq` or `node -e` so large filing excerpts never flood context.

### Step 1: Frame the Priced-In Consensus
Establish what the market and vocal commentators currently believe before hunting for cracks:
```bash
PATH="$HOME/.local/bin:$PATH" cbk pack +variant "<thesis_or_debate>" --tickers <TICKERS...> --json > /tmp/cbk-variant-pack.json
PATH="$HOME/.local/bin:$PATH" cbk scout web "<ticker_or_theme> consensus expectations" --json > /tmp/cbk-variant-web.json
PATH="$HOME/.local/bin:$PATH" cbk kol stances <PRIMARY_TICKER> --limit 10 --json > /tmp/cbk-variant-kol.json
```
Optionally add `cbk kol shifts --sym <PRIMARY_TICKER> --limit 10 --json` to spot early defections among tracked commentators.

### Step 2: Collide Consensus Against Primary Hard Facts
Test every consensus assumption against primary disclosures, non-routine insider money, institutional tape, and live odds:
```bash
# Primary SEC text & newly added risk language
PATH="$HOME/.local/bin:$PATH" cbk filings scan <PRIMARY_TICKER> --kw "<bottleneck_or_driver>" --forms 10-K 10-Q 8-K --limit 5 --json > /tmp/cbk-variant-edgar.json
PATH="$HOME/.local/bin:$PATH" cbk filings risk-diff <PRIMARY_TICKER> --limit 10 --json > /tmp/cbk-variant-risks.json

# Open-market (non-10b5-1) executive transactions & 13F positioning
PATH="$HOME/.local/bin:$PATH" cbk smart insiders <PRIMARY_TICKER> --non-plan-only --limit 15 --json > /tmp/cbk-variant-insiders.json

# Institutional order flow, current quote context, and prediction-market pricing
PATH="$HOME/.local/bin:$PATH" cbk market flow <PRIMARY_TICKER> --json > /tmp/cbk-variant-flow.json
PATH="$HOME/.local/bin:$PATH" cbk scout odds "<macro_or_catalyst_topic>" --json > /tmp/cbk-variant-odds.json
PATH="$HOME/.local/bin:$PATH" cbk calendar upcoming --tickers <PRIMARY_TICKER> --days 30 --limit 10 --json > /tmp/cbk-variant-cal.json
```

### Step 3: Compile an Objective Falsification Kill Switch
Every credible variant thesis needs an explicit condition that proves it wrong. Compile the falsification trigger via read-only `watch compile`:
```bash
PATH="$HOME/.local/bin:$PATH" cbk watch compile "<falsification_condition>" --sym <PRIMARY_TICKER> --json > /tmp/cbk-variant-killswitch.json
```
- Keep the workflow **read-only** unless the user explicitly asks to activate live monitoring.
- If the user asks to create the watch item, respect the `exit 10` (`confirmation_required`) gate: show the compiled plan first, obtain explicit confirmation, and run `cbk watch create ... --yes --json` at most once (never auto-retry writes).

### Step 4: Synthesize the Variant View Desk Note
Follow [Variant Note Rubric](references/variant-note-rubric.md) to deliver a tight, institutional-grade note:
1. **Executive Variant Call**: One-paragraph statement of where consensus is anchored vs what primary evidence shows.
2. **Consensus vs Fact Collision Table**: Side-by-side rows pairing each consensus claim with primary counter-evidence (`filings scan`, `risk-diff`, `smart insiders`, `market flow`, `scout odds`) and exact `citations` (`sourceId`, `occurredAtUtc`, `tradingDateEt`, `sourceUrl`).
3. **Catalyst Window & Asymmetry**: Dated upcoming events from `calendar upcoming` that force the market to re-price the gap.
4. **Compiled Kill Switch**: Exact falsification rule validated by `cbk watch compile` so the thesis never turns into unfalsifiable conviction.

If primary evidence actually **confirms** consensus instead of contradicting it, say so plainly—never manufacture a fake contrarian angle when the data agrees with the street.
