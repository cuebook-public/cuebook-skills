# Variant View Desk Note Rubric

Use this structure when formatting `variant-hunter` deliverables so every non-consensus claim stays auditable and falsifiable.

## Required Sections

### 1. Variant Summary
- **Asset & As-Of**: Canonical ticker, current price/session from `cbk`, and `meta.asOf` UTC timestamp.
- **Street / Narrative Baseline**: 2-3 sentences summarizing dominant expectations from `cbk pack +variant`, `cbk scout web`, and `cbk kol stances`.
- **Variant Edge**: The specific mechanism, contract clause, inventory/capex footnote, insider Cluster, or flow divergence the market is under-weighting.

### 2. Primary Evidence Collision Matrix

| Consensus Assumption | Primary Fact (`cbk` Source) | Signal Direction | Citation (`sourceId` / Date) |
| --- | --- | --- | --- |
| Example: Demand acceleration is broad-based | Operating margin expanded while CapEx surged faster than OCF, compressing FCF (`assets financials`), and recent 8-K/10-Q highlights customer concentration (`filings list`) | Cautionary divergence | `sec:...` / `YYYY-MM-DD` |
| Example: Management is bullish at current multiples | Three C-suite officers sold shares outside 10b5-1 plans (`smart insiders --non-plan-only`) | Bearish confirmation | `form4:...` / `YYYY-MM-DD` |

### 3. Catalyst Path
- List concrete dated checkpoints (`earnings`, `8-K`, `macro` print, or `scout odds` resolution date) within the next 14-90 days.

### 4. Falsification & Manual Review Checkpoints
- State the exact observable metric, filing disclosure, insider cluster reversal, or price/flow condition that invalidates the variant thesis.
- Pair each checkpoint with its review date (`calendar upcoming` / reporting window) and the read-only `cbk` command to re-verify it.

## Quality Rules
- Every factual assertion must map to a `citations` entry from `cbk` output.
- Separate Discretionary Form 4 prints (`--non-plan-only`) from scheduled tax/plan sales.
- When `filings list` or `scout odds` returns empty or neutral evidence, report "No divergence found on this axis" rather than stretching weak signals.
