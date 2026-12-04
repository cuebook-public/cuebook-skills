# Alert Playbook

How `portfolio-watch` decides what deserves the user's attention and how an alert reads. The helper's `poll` output is a list of candidates the user has not seen; this playbook turns candidates into zero to three alerts.

## What Qualifies

Judge each candidate by one question: would a person holding this position want to be interrupted for it?

| Candidate (`kind`) | Alert when | Otherwise |
| --- | --- | --- |
| `filing` | Official disclosure on a held company: earnings (`earn`), executive change (`exec`), deal or M&A (`deal`, `ma`), offering, debt, or buyback (`offer`, `debt`, `buyback`), major holder change (`holder`), or any `formType == "8-K"` | Routine `annual` / `quarter` re-filings and marketing press releases stay quiet unless they contain a new number or decision |
| `insider_trade` | A non-plan open-market **buy** of any size, or a non-plan sell of at least USD 1M | Small sells stay quiet |
| `price_move` | Always. Pair it with the most plausible driver among this check's new items; if none fits, say no driver is visible in Cuebook yet | Never silent |
| `brief_progress` | A concrete development about the held asset itself: a number, a date, a decision, a legal or regulatory step, a product or contract event | Commentary, recaps of old news, and price recaps already covered by `price_move` stay quiet |
| `brief_bullish` / `brief_bearish` | Use as the "why it matters" side of an alert triggered by something else, or alone when it introduces a new risk or catalyst with `sourceCount >= 2` | Single-source opinion stays quiet |
| `kolReversals` tally | Three or more tracked commentators closed the same-direction stance since the last check; report it as a shift in sentiment with the count | Fewer than three stays quiet |
| `macro_reported` | A tier-one print (jobs, CPI, PCE, rate decision, GDP) with `expectationOutcome` of `above` or `below`; one portfolio-level line naming the holdings most exposed to rates or risk appetite | In-line prints and second-tier series stay quiet |
| `macro_upcoming` | A tier-one release inside the next 24 hours; one heads-up line, once | Everything else stays quiet |
| `corporate_event_upcoming` | Earnings or a shareholder event for a held company: once when it first appears inside seven days, once the day before | None |
| `narrative_event` | The event names a held asset or changes the economics of its business | Loose thematic links stay quiet |

Rules that apply across the table:

- **Cap**: at most three alerts per check, ordered by position weight times the size of the development. Fold the rest into one closing line ("Also new: ...") or drop them.
- **Merge**: a filing, a brief note, and a price move about the same event are one alert.
- **Baseline check** (`firstRun: true`): summarize instead of alerting. One line per holding on where it stands, then the two or three developments from the last 24 hours that matter most.
- **Quiet check**: if nothing qualifies, deliver nothing (or the one-line "nothing new" confirmation in chat). Still acknowledge the tick.
- **No repeats**: never restate an item from an earlier check unless a new development builds on it, and then lead with what is new.

## How an Alert Reads

Write in the user's language, in plain sentences, the way a sharp colleague would message them. Lead with the holding and the fact.

```text
ACME · down 5.2% today
What happened: ACME filed an 8-K on Dec 3 saying its CFO leaves on Dec 31 and that Q4 revenue will land at the low end of guidance.
Your position: 40 shares, about $5,780 (19% of what I track for you). Today's move is roughly -$310; you are still +22% against your $118 cost.
Why it matters here: a guidance cut plus a finance-chief exit is the bearish thread in Cuebook's brief for ACME this week (3 sources).
Source: SEC 8-K, Dec 3 21:05 UTC · <sourceUrl>
```

- **Line 1**: symbol plus the headline fact or move.
- **What happened**: facts with dates and numbers from the candidate text. No adjectives the source does not support.
- **Your position**: only what the user gave. With quantity: size, today's dollar impact, weight among tracked holdings. With cost: distance from cost. With neither: skip this line rather than guess.
- **Why it matters here**: the link between the event and this position, drawn from the brief's bullish/bearish notes, the filing category, or the size of the move. One sentence.
- **Source**: the origin and its time; add `sourceUrl` when the candidate or a budgeted `cbk scout cues` lookup provides one.

Keep it under about 120 words per alert. Do not append trading suggestions, generic risk warnings, or apologies for incompleteness. If something is unknown, state the specific unknown ("no filing yet", "driver not visible in Cuebook").

## Reading the Position Snapshot

- `dayChangePct` compares the live price with the previous close; `session` says whether that price is pre-market, regular, post-market, or 24x7 crypto. Name the session when it is not the regular one.
- `sinceLastCheckPct` compares with the price recorded at the last acknowledged check; it is `null` on the first check.
- `moveThresholdPct` defaults to 4 for equities and 6 for crypto and can be changed with `init --equity-move-pct` / `--crypto-move-pct`. A move alerts once per threshold multiple per day (a holding that falls 4% and later 8% alerts twice).
- Equity quotes outside regular hours may be contract-reference prices; treat `positionValue` and `dayPnl` as approximate and round them.

## Coverage Notes to Pass On

Mention a gap once, when it first appears, in one sentence:

- `NO_ASSET_BRIEF`: Cuebook has no rolling brief for this asset; the watch covers filings, insider trades, sentiment reversals, and price for it.
- `BRIEF_WINDOW_SATURATED`: the brief exposes only the five newest notes per kind, and all of them were new this time, so some may have rotated out since the last check. Suggest a shorter interval for that holding.
- `NO_QUOTE` or entries in `errors[]`: say which holding or source could not be read this time.
