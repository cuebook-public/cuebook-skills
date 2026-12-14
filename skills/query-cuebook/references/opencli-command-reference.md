# Cuebook OpenCLI Command & Scope Reference

Canonical quick reference for `query-cuebook` and sibling Cuebook Skills. Runtime truth always comes from `cbk schema [domain] --json [--server <web_origin>]`.

## 1. Closed `CLI_SCOPES` Enum (11 Scopes Across 10 Domains)

| Domain | `--domain` value | `CLI_SCOPES` | Coverage |
| --- | --- | --- | --- |
| Market | `market` | `market:read` | Real-time quotes, OHLCV candles, technicals, capital flow, market overview |
| Assets | `assets` | `assets:read` | Symbol search, company/crypto profile (`themes[].purity` & `revenueSharePct`), SEC XBRL standardized financials & earnings surprises, 10-K value-chain graph, cross-platform asset discussion, IPO lockup & token unlock schedules |
| Filings | `filings` | `filings:read` | Company announcements & SEC filing metadata (`formType` + 13 `--kind` tags) |
| Smart Money | `smart` | `smart:read` | 13F institutional holders, Form 4 insider trades, Congress trades, person wealth |
| KOL | `kol` | `kol:read` | Bull/bear stance ratios, recent stance reversals, channel track record |
| Scout | `scout` | `scout:read` | Hot event clusters, Cue stream, external web search, Polymarket odds |
| Calendar | `calendar` | `calendar:read` | Upcoming earnings/split/IPO/lockup/token-unlock catalysts, IPO calendar, macro releases & surprises |
| Pack | `pack` | `pack:read` | Composite `+ticker` dossier (with `lockupOverview`), `+story` timeline, `+variant` collision pack |
| Personal | `me` | `me:read` | Personal following (`me following`), watchlist (`me watchlist`), and saved Cues (`me cues`) |
| Watch | `watch` | `watch:read`, `watch:write` | Read-only natural-language watch rule compiler & watch list (`watch:read`); confirmation-gated sentinel create & stop (`watch:write`, `exit 10` without `--yes`) |

Ordered 11-scope array:
`["market:read", "assets:read", "filings:read", "smart:read", "kol:read", "scout:read", "calendar:read", "pack:read", "me:read", "watch:read", "watch:write"]`

## 2. Argument Syntax Rules & All 36 Catalog Methods

- **Positional variadic arguments** use spaces: `cbk market quote NVDA BTC --json`.
- **Named `string_array` options** (`--domains`, `--tickers`, `--types`, `--status`) **must use comma-separated values without spaces**: e.g. `--domains sec.gov,wsj.com`, `--tickers NVDA,TSM`, `--types earnings,stock_split,ipo_listing,ipo_lockup,token_unlock`, `--status upcoming,priced,listed`.
- **`market candles --venue` & session transparency**: `--venue primary|off_session|auto`. Daily (`1d`) and weekly (`1w`) intervals default to primary-exchange regular-session spot candles, and responses explicitly return `provider` and `pricingPurpose`.
- **`filings list --kind` vs `formType`**: `--kind` filters only the 13 closed business tags (`earn | exec | deal | ma | debt | offer | holder | vote | annual | quarter | buyback | restr | other`). SEC form types such as `"8-K"`, `"10-K"`, and `"10-Q"` live in the response item's `formType` field—never pass `"8-K"` to `--kind` (which returns an empty set).
- **`smart insiders` default vs `--non-plan-only`**: Returns all Form 4 transactions (including linked dual-class shares) by default; pass `--non-plan-only` explicitly to filter out 10b5-1 scheduled plan trades.
- **`calendar upcoming --types` & unlock dual-date contract**: `--types` accepts comma-separated values (`earnings`, `stock_split`, `ipo_listing` [alias `ipo`], `ipo_lockup`, `token_unlock`, `dividend`). Unlock events sort and filter by actionable trading day (`effectiveTradeDateEt`) while returning both literal expiry (`nominalUnlockDateEt`) and first full tradable session (`effectiveTradeDateEt`, e.g. next NYSE trading day when `unlockTiming == "after_market_close"`), plus `effectiveMaxUnits`, `pctOfCirculatingOrFloat`, `pctOfTotalSupply`, `estimatedValueUsd`, `holderGroup`, and `unlockKind`.
- **`pack +ticker` `lockupOverview`**: Automatically attaches `lockupOverview` (`null` or `{ market, lockupRegime, status, nextUnlock, activePriceGates }`) when an equity IPO/secondary lockup or Crypto vesting schedule exists.
- **`me following` vs `me watchlist` (`me:read`)**: `cbk me following [--type all|assets|kols] [--limit 50] --json` remains compatible with `cbk me watchlist`; prefer `--type assets` to query followed assets only and `--type kols` to query followed KOLs only. Returned `kols[].subjectKey` (`person:<uuid>` or `channel:<uuid>`) can be passed directly to `cbk kol profile <subjectKey> --json` to drill into that KOL's profile and recent viewpoints.
- **`watch` compile-then-confirm workflow (`watch:read` -> `watch:write`)**: `cbk watch compile "<rule>" --sym <ticker> --json` is strictly read-only (`heavy: true`) and returns executable `createPayloads[]`. Invoking `cbk watch create` or `cbk watch stop` without `--yes` triggers `412 CONFIRMATION_REQUIRED` (`exit 10`); only pass `--yes` after explicit user approval.

1. `market.quotes.get`: `cbk market quote <tickers...> --json` (`market:read`)
2. `market.candles.get`: `cbk market candles <ticker> [--interval 1d] [--venue primary|off_session|auto] [--limit 60] --json` (`market:read`)
3. `market.technicals.get`: `cbk market technicals <ticker> --json` (`market:read`)
4. `market.flow.get`: `cbk market flow <ticker> --json` (`market:read`)
5. `market.overview.get`: `cbk market overview --json` (`market:read`)
6. `assets.catalog.search`: `cbk assets search <query> [--limit 10] --json` (`assets:read`)
7. `assets.profile.get`: `cbk assets profile <ticker> --json` (`assets:read`)
8. `assets.financials.get`: `cbk assets financials <ticker> [--limit 8] --json` (`assets:read`) — standardized SEC XBRL quarterly/annual/TTM revenue, operating income/OPM, net income, R&D, OCF/CapEx/FCF, cash & debt, market cap/trailing P/E, and recent earnings consensus comparisons
9. `assets.chain.get`: `cbk assets chain <ticker> [--limit 20] --json` (`assets:read`)
10. `assets.discussion.get`: `cbk assets discussion <ticker> [--days 30] [--per-day 3] [--limit 90] [--locale en|zh] --json` (`assets:read`) — hourly mention counts plus top X, YouTube, podcast, and newsletter cards per platform per day
11. `assets.lockup.get`: `cbk assets lockup <ticker> --json` (`assets:read`) — `assets.lockup.get.v1`: `schedule`, `supplyBreakdown`, split-adjusted `tranches` (`nominalUnlockDateEt`, `effectiveTradeDateEt`, `rolledInUnits`, `waivedOutUnits`, `effectiveMaxUnits`, `pctOfCirculatingOrFloat`, `conditionSpec`), `revisionEvents` (`8-K` waivers, `Form 144` notices, governance/rollovers), and `realizedSellSignals`
12. `filings.announcements.list`: `cbk filings list <ticker> [--kind <earn|exec|deal|ma|debt|offer|holder|vote|annual|quarter|buyback|restr|other>] [--limit 10] [--cursor <c>] --json` (`filings:read`)
13. `smart.holders.list`: `cbk smart holders <ticker> [--limit 10] --json` (`smart:read`)
14. `smart.insiders.list`: `cbk smart insiders <ticker> [--non-plan-only] [--limit 15] --json` (`smart:read`)
15. `smart.congress.list`: `cbk smart congress [--sym <ticker>] [--limit 15] --json` (`smart:read`)
16. `smart.person.get`: `cbk smart person <query> --json` (`smart:read`)
17. `kol.stances.get`: `cbk kol stances <ticker> [--limit 10] --json` (`kol:read`)
18. `kol.shifts.list`: `cbk kol shifts [--sym <ticker>] [--limit 10] --json` (`kol:read`)
19. `kol.profile.get`: `cbk kol profile <handle|subjectKey> --json` (`kol:read`)
20. `scout.events.hot`: `cbk scout hot [--limit 10] --json` (`scout:read`)
21. `scout.cues.list`: `cbk scout cues [--sym <ticker>] [--q <query>] [--limit 10] --json` (`scout:read`)
22. `scout.web.search`: `cbk scout web <topic> [--domains <d1,d2>] --json` (`scout:read`)
23. `scout.odds.search`: `cbk scout odds <topic> --json` (`scout:read`)
24. `pack.ticker.dossier`: `cbk pack +ticker <ticker> --json` (`pack:read`, shortcut; includes `lockupOverview`)
25. `pack.story.build`: `cbk pack +story <query> --json` (`pack:read`, shortcut)
26. `pack.variant.analyze`: `cbk pack +variant <thesis> [--tickers <T1,T2>] --json` (`pack:read`, shortcut)
27. `calendar.events.upcoming`: `cbk calendar upcoming [--tickers <T1,T2>] [--types <earnings,stock_split,ipo_listing,ipo_lockup,token_unlock,dividend>] [--days 14] [--limit 20] --json` (`calendar:read`)
28. `calendar.ipo.list`: `cbk calendar ipo [--status <upcoming,priced,listed>] [--days 30] [--limit 30] --json` (`calendar:read`) — `calendar.ipo.list.v1`
29. `calendar.macro.list`: `cbk calendar macro [--days 14] [--limit 20] --json` (`calendar:read`)
30. `me.following.get`: `cbk me following [--type <all|assets|kols>] [--limit 50] --json` (`me:read`)
31. `me.watchlist.get`: `cbk me watchlist [--limit 50] --json` (`me:read`)
32. `me.cues.list`: `cbk me cues [--limit 20] [--cursor <c>] --json` (`me:read`)
33. `watch.plan.compile`: `cbk watch compile <rule> [--sym <ticker>] [--tickers <T1,T2>] [--locale en] [--tz America/New_York] --json` (`watch:read`, `heavy: true`) — `watch.plan.compile.v1`: returns `compiledLegs`, `createPayloads[]`, `coverageGaps`, and `planWarnings` with zero DB writes
34. `watch.items.create`: `cbk watch create --sym <ticker> [--text <text>] [--label <label>] [--capability <cap>] [--event-date <YYYY-MM-DD>] [--price-level <num>] [--price-op <gte|lte>] [--action <act>] [--direction <dir>] [--side <side>] [--usd <num>] [--at-least <int>] [--annual-pct <num>] [--rate-op <op>] [--pool-item-id <id>] [--locale en] [--yes] --json` (`watch:write`, `risk: "write"`, exits `10` without `--yes`) — `watch.items.create.v1`
35. `watch.items.list`: `cbk watch list [--bucket <watching|triggered|ended|all>] [--sym <ticker>] [--limit 20] [--locale en] --json` (`watch:read`) — `watch.items.list.v1`
36. `watch.items.stop`: `cbk watch stop <todo_id> [--yes] --json` (`watch:write`, `risk: "write"`, exits `10` without `--yes`) — `watch.items.stop.v1`

## 3. Envelope, Exit Codes & Server Bucket Discipline

- **`exit 0` (stdout)**: `{ "ok": true, "identity": "user", "data": ..., "citations": [...], "warnings": [...], "meta": { "method": "...", "asOf": "...", "accessTier": "..." } }`
  - Note: on `cbk whoami --json`, if `data.accessTier === "none"`, the user is already authenticated—do **not** rerun `cbk auth login`; direct them to `<web_origin>/cli/auth` to activate Pro membership with USDC/USDT stablecoins, then re-verify `cbk whoami --json`.
- **`exit 2` (stderr)**:
  - `CLI_AUTH_REQUIRED` / `ACCESS_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED`: run Split-Flow `cbk auth login --no-wait --json [--server <web_origin>]`, display `verificationUrl` + `userCode`, wait for user confirmation, then run `cbk auth login --complete --json [--server <web_origin>]` (must pass the same `--server` / `CUEBOOK_SERVER_URL` so `pending-auth.json` resolves in the matching bucket).
  - `SUBSCRIPTION_REQUIRED`: session token is valid; skip `auth login` and direct user to `<web_origin>/cli/auth` to subscribe with stablecoins, then re-run `cbk whoami --json [--server <web_origin>]`.
  - `INSUFFICIENT_SCOPE`: step up with `cbk auth login --no-wait --scope <s1,s2> --json [--server <web_origin>]` followed by `cbk auth login --complete --json [--server <web_origin>]`.
- **`exit 1` (stderr)**: Validation, `RATE_LIMITED`, `DAILY_QUOTA_EXCEEDED`, `CLI_DISABLED`, or network transport error.
- **`exit 10` (stderr)**: `CONFIRMATION_REQUIRED` (`412`) returned when invoking either of the 2 `watch:write` methods (`cbk watch create`, `cbk watch stop`) without `--yes`. Present the exact sentinel parameters or `<todo_id>` to the user and pass `--yes` only after explicit user confirmation; the other 34 catalog methods are strictly read-only.
