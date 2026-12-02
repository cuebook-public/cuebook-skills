# Morning Desk Brief Template

Formatting guide for `morning-desk-brief` outputs. Optimize for rapid pre-open scanning without losing source precision.

## Standard Brief Layout

### 1. Pre-Market Tape & Watchlist Movers (`asOf` UTC / ET)
- **Macro / Index Pulse**: 1-2 lines from `cbk market overview`.
- **Watchlist Standouts**: Compact table of top movers (`Symbol | Price | Session/Change | Driver`) from `cbk me watchlist` + `cbk market quote`.

### 2. Overnight 8-K Disclosures & Non-Plan Form 4 Prints
- **Material 8-Ks (`cbk filings list <TICKER> --limit 10 --json`, filtered on `formType == "8-K"`)**: Item summary, `kind` tag (`deal`, `exec`, `earn`, etc.), filing timestamp, and `citations` reference. Never pass `"8-K"` to `--kind`.
- **Discretionary Insider Trades (`cbk smart insiders --non-plan-only`)**: Insider name/title, buy vs sell, share/dollar size, transaction date, and `sourceId`.
- If no fresh overnight items exist in the lookback window, write one clean line: `No material overnight 8-K or non-plan Form 4 prints across tracked symbols.`

### 3. KOL Stance Reversals (`cbk kol shifts`)
- Bullet only genuine stance flips (`prior -> current`), noting channel track record where available.

### 4. Today's Corporate & Macro Calendar (`cbk calendar upcoming --tickers <T1,T2>` & `cbk calendar macro`)
- Chronological checklist of today's macro releases (with consensus/prior figures) and upcoming 48h-7d watchlist earnings or product events.

## Signal Hygiene
- Never mix scheduled 10b5-1 plan sales into discretionary insider highlights.
- Always distinguish pre-market, regular-session, and post-market quote timestamps from `cbk` envelopes.
- Never fabricate consensus estimates or calendar times absent from `cbk` output.
