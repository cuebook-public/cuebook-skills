# Cuebook OpenCLI Command & Scope Reference

Canonical quick reference for `query-cuebook` and sibling Cuebook Skills. Runtime truth always comes from `cbk schema [domain] --json [--server <web_origin>]`.

## 1. Closed `CLI_SCOPES` Enum (9 Read-Only Scopes Across 9 Domains)

| Domain | `--domain` value | `CLI_SCOPES` | Coverage |
| --- | --- | --- | --- |
| Market | `market` | `market:read` | Real-time quotes, OHLCV candles, technicals, capital flow, market overview |
| Assets | `assets` | `assets:read` | Symbol search, company/crypto profile (`themes[].purity` & `revenueSharePct`), SEC XBRL standardized financials & earnings surprises, 10-K value-chain graph |
| Filings | `filings` | `filings:read` | Company announcements & SEC filing metadata (`formType` + 13 `--kind` tags) |
| Smart Money | `smart` | `smart:read` | 13F institutional holders, Form 4 insider trades, Congress trades, person wealth |
| KOL | `kol` | `kol:read` | Bull/bear stance ratios, recent stance reversals, channel track record |
| Scout | `scout` | `scout:read` | Hot event clusters, Cue stream, external web search, Polymarket odds |
| Calendar | `calendar` | `calendar:read` | Upcoming earnings/corporate catalysts, macro releases & surprises |
| Pack | `pack` | `pack:read` | Composite `+ticker` dossier, `+story` timeline, `+variant` collision pack |
| Personal | `me` | `me:read` | Personal following (`me following`), watchlist (`me watchlist`), and saved Cues (`me cues`) |

Ordered 9-scope array:
`["market:read", "assets:read", "filings:read", "smart:read", "kol:read", "scout:read", "calendar:read", "pack:read", "me:read"]`

## 2. Argument Syntax Rules & All 28 Catalog Methods

- **Positional variadic arguments** use spaces: `cbk market quote NVDA BTC --json`.
- **Named `string_array` options** (`--domains`, `--tickers`) **must use comma-separated values without spaces**: e.g. `--domains sec.gov,wsj.com`, `--tickers NVDA,TSM`.
- **`market candles --venue` & session transparency**: `--venue primary|off_session|auto`. Daily (`1d`) and weekly (`1w`) intervals default to primary-exchange regular-session spot candles, and responses explicitly return `provider` and `pricingPurpose`.
- **`filings list --kind` vs `formType`**: `--kind` filters only the 13 closed business tags (`earn | exec | deal | ma | debt | offer | holder | vote | annual | quarter | buyback | restr | other`). SEC form types such as `"8-K"`, `"10-K"`, and `"10-Q"` live in the response item's `formType` field—never pass `"8-K"` to `--kind` (which returns an empty set).
- **`smart insiders` default vs `--non-plan-only`**: Returns all Form 4 transactions (including linked dual-class shares) by default; pass `--non-plan-only` explicitly to filter out 10b5-1 scheduled plan trades.
- **`me following` vs `me watchlist` (`me:read`)**: `cbk me following [--type all|assets|kols] [--limit 50] --json` remains compatible with `cbk me watchlist`; prefer `--type assets` to query followed assets only and `--type kols` to query followed KOLs only. Returned `kols[].subjectKey` (`person:<uuid>` or `channel:<uuid>`) can be passed directly to `cbk kol profile <subjectKey> --json` to drill into that KOL's profile and recent viewpoints.

1. `market.quotes.get`: `cbk market quote <tickers...> --json` (`market:read`)
2. `market.candles.get`: `cbk market candles <ticker> [--interval 1d] [--venue primary|off_session|auto] [--limit 60] --json` (`market:read`)
3. `market.technicals.get`: `cbk market technicals <ticker> --json` (`market:read`)
4. `market.flow.get`: `cbk market flow <ticker> --json` (`market:read`)
5. `market.overview.get`: `cbk market overview --json` (`market:read`)
6. `assets.catalog.search`: `cbk assets search <query> [--limit 10] --json` (`assets:read`)
7. `assets.profile.get`: `cbk assets profile <ticker> --json` (`assets:read`)
8. `assets.financials.get`: `cbk assets financials <ticker> [--limit 8] --json` (`assets:read`) — standardized SEC XBRL quarterly/annual/TTM revenue, operating income/OPM, net income, R&D, OCF/CapEx/FCF, cash & debt, market cap/trailing P/E, and recent earnings consensus comparisons
9. `assets.chain.get`: `cbk assets chain <ticker> [--limit 20] --json` (`assets:read`)
10. `filings.announcements.list`: `cbk filings list <ticker> [--kind <earn|exec|deal|ma|debt|offer|holder|vote|annual|quarter|buyback|restr|other>] [--limit 10] [--cursor <c>] --json` (`filings:read`)
11. `smart.holders.list`: `cbk smart holders <ticker> [--limit 10] --json` (`smart:read`)
12. `smart.insiders.list`: `cbk smart insiders <ticker> [--non-plan-only] [--limit 15] --json` (`smart:read`)
13. `smart.congress.list`: `cbk smart congress [--sym <ticker>] [--limit 15] --json` (`smart:read`)
14. `smart.person.get`: `cbk smart person <query> --json` (`smart:read`)
15. `kol.stances.get`: `cbk kol stances <ticker> [--limit 10] --json` (`kol:read`)
16. `kol.shifts.list`: `cbk kol shifts [--sym <ticker>] [--limit 10] --json` (`kol:read`)
17. `kol.profile.get`: `cbk kol profile <handle|subjectKey> --json` (`kol:read`)
18. `scout.events.hot`: `cbk scout hot [--limit 10] --json` (`scout:read`)
19. `scout.cues.list`: `cbk scout cues [--sym <ticker>] [--q <query>] [--limit 10] --json` (`scout:read`)
20. `scout.web.search`: `cbk scout web <topic> [--domains <d1,d2>] --json` (`scout:read`)
21. `scout.odds.search`: `cbk scout odds <topic> --json` (`scout:read`)
22. `pack.ticker.dossier`: `cbk pack +ticker <ticker> --json` (`pack:read`, shortcut)
23. `pack.story.build`: `cbk pack +story <query> --json` (`pack:read`, shortcut)
24. `pack.variant.analyze`: `cbk pack +variant <thesis> [--tickers <T1,T2>] --json` (`pack:read`, shortcut)
25. `calendar.events.upcoming`: `cbk calendar upcoming [--tickers <T1,T2>] [--days 14] [--limit 20] --json` (`calendar:read`)
26. `calendar.macro.list`: `cbk calendar macro [--days 14] [--limit 20] --json` (`calendar:read`)
27. `me.watchlist.get`: `cbk me watchlist [--limit 50] --json` (`me:read`)
28. `me.cues.list`: `cbk me cues [--limit 20] [--cursor <c>] --json` (`me:read`)

## 3. Envelope, Exit Codes & Server Bucket Discipline

- **`exit 0` (stdout)**: `{ "ok": true, "identity": "user", "data": ..., "citations": [...], "warnings": [...], "meta": { "method": "...", "asOf": "...", "accessTier": "..." } }`
  - Note: on `cbk whoami --json`, if `data.accessTier === "none"`, the user is already authenticated—do **not** rerun `cbk auth login`; direct them to `<web_origin>/cli/auth` to activate Pro membership with USDC/USDT stablecoins, then re-verify `cbk whoami --json`.
- **`exit 2` (stderr)**:
  - `CLI_AUTH_REQUIRED` / `ACCESS_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED`: run Split-Flow `cbk auth login --no-wait --json [--server <web_origin>]`, display `verificationUrl` + `userCode`, wait for user confirmation, then run `cbk auth login --complete --json [--server <web_origin>]` (must pass the same `--server` / `CUEBOOK_SERVER_URL` so `pending-auth.json` resolves in the matching bucket).
  - `SUBSCRIPTION_REQUIRED`: session token is valid; skip `auth login` and direct user to `<web_origin>/cli/auth` to subscribe with stablecoins, then re-run `cbk whoami --json [--server <web_origin>]`.
  - `INSUFFICIENT_SCOPE`: step up with `cbk auth login --no-wait --scope <s1,s2> --json [--server <web_origin>]` followed by `cbk auth login --complete --json [--server <web_origin>]`.
- **`exit 1` (stderr)**: Validation, `RATE_LIMITED`, `DAILY_QUOTA_EXCEEDED`, `CLI_DISABLED`, or network transport error.
- **`exit 10` (stderr)**: Reserved protocol code (`CONFIRMATION_REQUIRED`) for future write-capable commands; all 28 current catalog methods are strictly read-only.
