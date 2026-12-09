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

### 4. Today's Catalyst, Supply-Unlock & Macro Calendar (`cbk calendar upcoming`, `cbk assets lockup` & `cbk calendar macro`)
- Chronological checklist of today's macro releases (with consensus/prior figures) and upcoming 48h-7d watchlist earnings, stock splits, or IPO listings.
- **7-Day Supply-Side Unlock Radar (`--types earnings,stock_split,ipo_listing,ipo_lockup,token_unlock` + `cbk assets lockup <TICKER>`)**: Flag any US IPO lockup expiry or major Crypto cliff unlock on tracked symbols. Always report both literal/post-close expiry (`nominalUnlockDateEt`, `unlockTiming`) and first full tradable impact session (`effectiveTradeDateEt`), `pctOfCirculatingOrFloat`, rolled-in share overhang (`rolledInUnits`), and any fresh SEC `Form 144` (`rule144_notice`) or `8-K` underwriter waiver (`underwriter_waiver`).

## Signal Hygiene
- Never mix scheduled 10b5-1 plan sales into discretionary insider highlights.
- Never conflate a post-market lockup expiry date (`nominalUnlockDateEt`) with the first actionable open (`effectiveTradeDateEt`).
- Always distinguish pre-market, regular-session, and post-market quote timestamps from `cbk` envelopes.
- Never fabricate consensus estimates or calendar times absent from `cbk` output.
