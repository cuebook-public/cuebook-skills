# Alert Playbook

How `portfolio-watch` explains where a position stands on the first run, decides what deserves the user's attention afterwards, and how an alert reads.

## Source Tiers

Cuebook's raw volume is dominated by individual social posts. A holdings companion that mirrors that volume reads like a social feed, so sources are ranked and the briefing draws on several of them.

| Tier | What it is | Role |
| --- | --- | --- |
| `official` | Regulatory filings, non-plan insider trades, macro prints, scheduled corporate events | Facts. Lead with these |
| `market` | Price against the user's own daily range, stored levels crossed, derivatives flow, aggregate positioning shifts | Facts about what the market did |
| `media` | Synthesized event cards from interviews, hearings, broadcasts, podcasts, and articles | What happened and who said it on the record |
| `digest` | Cuebook's rolling per-asset brief (progress, bullish, and bearish notes) and trending narrative events, built largely from social posts | Context and the "why it matters" side; rarely an alert on its own |

Individual commentator posts are not candidates at all. Commentator opinion appears only as counts (`commentatorPositioning`) and as a `sentiment_shift` when the balance moves.

Never include source links, post URLs, or account handles in anything sent to the user. Say what kind of source it is when that helps the reader weigh it ("in an 8-K filed this morning", "in testimony to the Senate committee").

## Cold-Start Briefing

The first message after setup answers "where does each of my positions stand right now?" from the `baseline` dossier plus the first `poll`. It also sets what later alerts are measured against, so be specific.

Per holding, four to six lines, each from a different part of the dossier:

```text
ACME · 40 shares, about $5,780 (19% of what I track for you), +22% against your $118 cost
Business: makes most of its money from data-center power systems (71% of revenue); two customers are a third of sales.
Last quarter: revenue $1.9B, +18% on the year; margin slipped to 31%. Next report: Feb 12.
Price: in a downtrend, 24% below its one-year high, sitting just above the $140-144 zone that held three times; a normal day is about a 3.5% swing.
Who is positioned how: 62% of tracked commentators lean bullish; options lean defensive (put/call 1.3); two executives sold $14M outside plans in the last 90 days; top holders unchanged last quarter.
On the record lately: an 8-K on Dec 3 about the CFO transition; coverage this week centers on the export-rule hearing.
What I will watch: (1) a close below $140; (2) the Feb 12 report, margin against 31%; (3) any further non-plan insider sale; (4) the export-rule decision due in January.
```

- Use only what the dossier contains; skip a line when its source is empty (crypto has no filings, insiders, or financials; say so once).
- Numbers over adjectives. State the level, the date, the percentage.
- The "What I will watch" line becomes the holding's `watchpoints`. Each one must be checkable from later poll items: a price level, a date, a filing type, an insider pattern, a positioning threshold, a named pending decision.
- If the user gave a reason for holding, add one line on how the current picture sits against it, and make at least one watchpoint test it.

After the holdings, three or four lines for the portfolio: the largest weights, exposure the holdings share (`sharedThemes`, `holdingsLinkedByValueChain`), and the macro and corporate dates in the next two weeks that touch them.

Close by saying how often checks run and that the user can change any watchpoint. Then, if the first poll holds anything `urgent` or anything that already hits a watchpoint, report it as the first alert.

## What Qualifies After the Baseline

Judge each item against the holding's stored card (`baseline.state`, `baseline.watchpoints`, `baseline.thesis`). The question: does this change the picture the user was given, or move one of the things they are watching?

| Item (`kind`) | Alert when | Otherwise |
| --- | --- | --- |
| any item with `urgent: true` | Always | Never silent |
| `level_cross` | Always; name the level and which watchpoint it is | Never silent |
| `price_move` | Always (the threshold is already scaled to the holding's own daily range). Pair it with the most plausible driver among this check's `official` and `media` items; if none fits, say no driver is visible in Cuebook yet | Never silent |
| `filing` | Earnings, executive change, deal or M&A, offering, debt, restructuring, buyback, major holder change | Routine periodic re-filings and marketing releases stay quiet unless they hit a watchpoint |
| `insider_trade` | A non-plan open-market buy of any size, a non-plan sell of at least USD 1M, or anything matching an insider watchpoint | Small sells stay quiet |
| `event_card` | It reports a decision, a number, a date, or an on-the-record statement about the held asset or about something a watchpoint names | Recaps, previews, opinion roundups, and cards where the holding is only mentioned in passing stay quiet |
| `flow_shift` / `sentiment_shift` | It matches a positioning watchpoint, or it accompanies another alert as supporting evidence | Alone and unlinked, fold into the closing line |
| `macro_reported` | A tier-one print (jobs, CPI, PCE, rate decision, GDP) with `expectationOutcome` of `above` or `below`; one portfolio-level line naming the holdings most exposed | In-line prints and second-tier series stay quiet |
| `macro_upcoming` / `corporate_event_upcoming` | A tier-one release inside 24 hours; earnings or a shareholder event for a held company when it first appears inside seven days and again the day before | Everything else stays quiet |
| `narrative_event` | It names a held asset or changes the economics of its business | Loose thematic links stay quiet |
| `brief_progress` | It states a concrete fact (number, date, decision, legal or regulatory step) that no `official` or `media` item in this check already covers, and it bears on a watchpoint | Commentary and price recaps stay quiet |
| `brief_bullish` / `brief_bearish` | Use as the "why it matters" side of an alert triggered by something else | Never an alert alone |

Rules across the table:

- **Cap**: at most three alerts per check, ordered urgent first, then watchpoint hits, then by position weight. Fold the rest into one closing line ("Also new: ...") or drop them.
- **Merge**: a filing, an event card, a digest note, and a price move about the same event are one alert.
- **No repeats**: read `alreadyTold` before writing. Never restate something the user was told unless a new development builds on it, and then lead with what is new.
- **Quiet check**: if nothing qualifies, deliver nothing (or the one-line "nothing new" confirmation in chat). Still acknowledge the tick.

## How an Alert Reads

Write in the user's language, in plain sentences, the way a sharp colleague would message them. Lead with the holding and the fact.

```text
ACME · down 5.2% today, through the $140 level we were watching
What happened: ACME filed an 8-K this morning saying Q4 revenue will land at the low end of guidance and that its CFO leaves on Dec 31.
Your position: 40 shares, about $5,480. Today's move is roughly -$300; you are still +16% against your $118 cost.
What it changes: this is watchpoint 1 (a close below $140) and it moves watchpoint 2: the Feb 12 report now starts from lowered guidance. Options were already leaning defensive.
```

- **Line 1**: symbol plus the headline fact or move.
- **What happened**: facts with dates and numbers from the item text. No adjectives the source does not support.
- **Your position**: only what the user gave. With quantity: size and today's dollar impact. With cost: distance from cost. With neither: skip this line.
- **What it changes**: which watchpoint or which part of the stated picture this touches, and in which direction. If it touches none but still qualified, say what is new about it in one sentence. When the user gave a reason for holding and the item bears on it, say so here.

Keep it under about 120 words per alert. No trading suggestions, generic risk warnings, or apologies for incompleteness. If something is unknown, state the specific unknown ("no filing yet", "driver not visible in Cuebook").

After delivery, write one line per alerted holding for `ack --told-file`: the date, the fact, and where it left the position. That line is what later checks read as `alreadyTold`.

## Keeping the Picture Current

The state card is a compact memory, not a log. `rebaseDue` on a holding says it is time to rewrite it:

| Reason | Meaning | What to do |
| --- | --- | --- |
| `NO_BASELINE` | No card saved yet | Run the cold start for this holding |
| `TOLD_LOG_FULL` | Eight alerts have accumulated since the card was written | Fold them into a new `state`, retire resolved watchpoints |
| `NEW_FINANCIALS` | A new earnings release or quarterly or annual report is out | Refresh numbers; the earnings watchpoint has resolved, set the next one |
| `BASELINE_STALE` | The card is more than two weeks old | Re-read the dossier and confirm levels and dates |

Run `baseline --symbol <SYMBOL>`, rewrite that holding's card, and `remember` it. A rewritten card keeps the user's stated reason unless they changed it. When a watchpoint is retired or added, tell the user in one line.

## Reading the Position Snapshot

- `dayChangePct` compares the live price with the previous close; `session` says whether that price is pre-market, regular, post-market, or 24x7 crypto. Name the session when it is not the regular one.
- `sinceLastCheckPct` compares with the price recorded at the last acknowledged check; it is `null` on the first check.
- `moveThresholdPct` is set per holding from its average daily range at baseline (never below 4 for equities and 6 for crypto, never above twice that). A move alerts once per threshold multiple per day.
- Equity quotes outside regular hours may be contract-reference prices; treat `positionValue` and `dayPnl` as approximate and round them.
- `flow` fields are `null` when the venue does not report them for that asset; do not read `null` as zero.

## Coverage Notes

Mention a gap once, when it first appears, in one sentence:

- `NO_ASSET_BRIEF`: Cuebook has no rolling brief for this asset; the watch covers price, filings, insider trades, positioning, and event coverage for it.
- `BRIEF_WINDOW_SATURATED`: the brief exposes only the five newest notes per kind and all were new, so some may have rotated out since the last check. A shorter interval helps.
- `EVENT_CARDS_SKIPPED_THIS_TICK`: something moved on this holding but the per-check budget went to more urgent holdings; its event cards are read on a later check. Not worth mentioning unless the user asks.
- `EVENT_CARDS_DAILY_BUDGET_SPENT`: the day's allowance of heavy calls is used; event coverage resumes tomorrow. Mention once.
- `EVENT_CARDS_UNAVAILABLE`, `NO_QUOTE`, or entries in `errors[]`: say which holding or source could not be read this time.
