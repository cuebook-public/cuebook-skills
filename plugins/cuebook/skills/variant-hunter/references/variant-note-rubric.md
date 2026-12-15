# Variant View Desk Note Rubric

Use this structure when formatting `variant-hunter` deliverables so every non-consensus claim stays auditable and falsifiable.

## Required Sections

### 1. Variant Summary
- **Asset & As-Of**: Canonical ticker, current price/session from `cbk`, and `meta.asOf` UTC timestamp.
- **Street / Narrative Baseline**: 2-3 sentences summarizing dominant expectations from `cbk pack +variant`, `cbk scout web`, and `cbk kol stances`.
- **Variant Edge**: The specific mechanism, contract clause, inventory/capex footnote, unlock/float supply mismatch, price-gated tranche wall, insider cluster, or flow divergence the market is under-weighting.

### 2. Primary Evidence Collision Matrix

| Consensus Assumption | Primary Fact (`cbk` Source) | Signal Direction | Citation (`sourceId` / Date) |
| --- | --- | --- | --- |
| Example: Demand acceleration is broad-based | Operating margin expanded while CapEx surged faster than OCF, compressing FCF (`cbk assets financials`), and recent 8-K/10-Q highlights customer concentration (`cbk filings list`) | Cautionary divergence | `sec:...` / `YYYY-MM-DD` |
| Example: Post-IPO / token float is clean until year-end | `cbk assets lockup` shows `pctOfCirculatingOrFloat` (Unlock / Float Ratio) at `28.4%` after `rolledInUnits` rollover, `conditionSpec.priceGate` sits `3.2%` above spot (`qualifiedDaysCount` nearing threshold), and `Form 144` notices + non-plan `Form 4` prints (`cbk smart insiders --non-plan-only`) confirm active insider selling conversion | Bearish supply overhang | `sec:424b4:...` / `YYYY-MM-DD` |
| Example: Imminent unlock will crush spot price | Despite a `12%` cliff unlock on `effectiveTradeDateEt`, `cbk assets lockup` shows zero `Form 144` / `8-K` waiver notices and `realizedSellSignals` + `smart insiders --non-plan-only` show zero discretionary insider sales while `market flow` accumulates | Bullish absorption variant | `sec:...` / `YYYY-MM-DD` |
| Example: Crypto breakout is over-leveraged retail froth (or equity rally lacks options support) | For Crypto: `cbk market derivatives` shows washed-out funding after `24h` long liquidations and positive `binanceSmartVsRetailDivergence`, `cbk assets onchain` confirms rising TVL, `holdersRevenue24hUsd`, and `7d` stablecoin net mints, and `cbk smart onchain` shows Top 10 CEX net outflows + Hyperliquid Top 100 whale net long accumulation above `liquidationClusters15Pct` (for US equities: `cbk market options` GEX/OI walls and unusual whale prints) | Bullish structural divergence | `defillama:...` / `YYYY-MM-DD` |

### 3. Catalyst & Supply Window
- List concrete dated checkpoints (`earnings`, `ipo_lockup`, `token_unlock`, `8-K`, `macro` print, or `scout odds` resolution date) within the next 14-90 days.
- For unlock events, explicitly report both literal/post-close expiry (`nominalUnlockDateEt`) and first actionable trading session (`effectiveTradeDateEt`).

### 4. Falsification & Watch Kill-Switch Checkpoints
- State the exact observable metric, filing disclosure, unlock conversion rate, insider cluster reversal, or price/flow condition that invalidates the variant thesis.
- Pair each checkpoint with its review date (`calendar upcoming` / reporting window), the read-only `cbk` command to re-verify it, and the read-only `cbk watch compile "<rule>" --sym <PRIMARY_TICKER> --json` draft (`createPayloads[]`, plus any `coverageGaps` / `planWarnings`).
- Note clearly that activating any compiled sentinel via `cbk watch create` triggers `exit 10` (`CONFIRMATION_REQUIRED`) without `--yes` and requires explicit user confirmation before passing `--yes`.

## Quality Rules
- Every factual assertion must map to a `citations` entry from `cbk` output (`cbk filings list`, `cbk assets lockup`, `cbk assets financials`, `cbk assets onchain`, `cbk smart insiders`, `cbk smart onchain`, `cbk market options`, `cbk market derivatives`, etc.). Never reference retired or fabricated commands.
- Separate Discretionary Form 4 prints (`--non-plan-only`) from scheduled tax/plan sales, and separate `Form 144` intent notices from realized `Form 4` executions.
- When `filings list`, `assets lockup`, or `scout odds` returns empty or neutral evidence, report "No divergence found on this axis" rather than stretching weak signals.
