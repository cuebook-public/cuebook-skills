# Cuebook OpenCLI Command & Scope Reference

Canonical quick reference for `query-cuebook` and sibling Cuebook Skills. Runtime truth always comes from `cbk schema [domain] --json`.

## 1. Closed `CLI_SCOPES` Enum (11 Scopes Across 10 Domains)

| Domain | `--domain` value | `CLI_SCOPES` | Coverage |
| --- | --- | --- | --- |
| Market | `market` | `market:read` | Real-time quotes, OHLCV candles, technicals, capital flow, market overview |
| Assets | `assets` | `assets:read` | Symbol search, company/crypto profile & financials, 10-K value-chain graph |
| Filings | `filings` | `filings:read` | Company announcements, SEC EDGAR keyword scan, 10-K/10-Q risk-factor diff |
| Smart Money | `smart` | `smart:read` | 13F institutional holders, Form 4 insider trades, Congress trades, person wealth |
| KOL | `kol` | `kol:read` | Bull/bear stance ratios, recent stance reversals, channel track record |
| Scout | `scout` | `scout:read` | Hot event clusters, Cue stream, external web search, Polymarket odds |
| Calendar | `calendar` | `calendar:read` | Upcoming earnings/corporate catalysts, macro releases & surprises |
| Pack | `pack` | `pack:read` | Composite `+ticker` dossier, `+story` timeline, `+variant` collision pack |
| Personal | `me` | `me:read` | Personal watchlist (`me watchlist`) and saved Cues (`me cues`) |
| Watch | `watch` | `watch:read`, `watch:write` | Read-only rule compiler & active list (`watch:read`); create/stop alerts (`watch:write` + `--yes`) |

Ordered 11-scope array:
`["market:read", "assets:read", "filings:read", "smart:read", "kol:read", "scout:read", "calendar:read", "pack:read", "me:read", "watch:read", "watch:write"]`

## 2. All 33 Catalog Methods

1. `market.quotes.get`: `cbk market quote <tickers...> --json` (`market:read`)
2. `market.candles.get`: `cbk market candles <ticker> [--interval 1d] [--limit 60] --json` (`market:read`)
3. `market.technicals.get`: `cbk market technicals <ticker> --json` (`market:read`)
4. `market.flow.get`: `cbk market flow <ticker> --json` (`market:read`)
5. `market.overview.get`: `cbk market overview --json` (`market:read`)
6. `assets.catalog.search`: `cbk assets search <query> [--limit 10] --json` (`assets:read`)
7. `assets.profile.get`: `cbk assets profile <ticker> --json` (`assets:read`)
8. `assets.chain.get`: `cbk assets chain <ticker> [--limit 20] --json` (`assets:read`)
9. `filings.announcements.list`: `cbk filings list <ticker> [--kind <kind>] [--limit 10] [--cursor <c>] --json` (`filings:read`)
10. `filings.edgar.scan`: `cbk filings scan <ticker> --kw <keyword> [--forms <forms...>] [--limit 5] --json` (`filings:read`)
11. `filings.risks.diff`: `cbk filings risk-diff <ticker> [--limit 10] --json` (`filings:read`)
12. `smart.holders.list`: `cbk smart holders <ticker> [--limit 10] --json` (`smart:read`)
13. `smart.insiders.list`: `cbk smart insiders <ticker> [--non-plan-only] [--limit 15] --json` (`smart:read`)
14. `smart.congress.list`: `cbk smart congress [--sym <ticker>] [--limit 15] --json` (`smart:read`)
15. `smart.person.get`: `cbk smart person <query> --json` (`smart:read`)
16. `kol.stances.get`: `cbk kol stances <ticker> [--limit 10] --json` (`kol:read`)
17. `kol.shifts.list`: `cbk kol shifts [--sym <ticker>] [--limit 10] --json` (`kol:read`)
18. `kol.profile.get`: `cbk kol profile <handle> --json` (`kol:read`)
19. `scout.events.hot`: `cbk scout hot [--limit 10] --json` (`scout:read`)
20. `scout.cues.list`: `cbk scout cues [--sym <ticker>] [--q <query>] [--limit 10] --json` (`scout:read`)
21. `scout.web.search`: `cbk scout web <topic> [--domains <domains...>] --json` (`scout:read`)
22. `scout.odds.search`: `cbk scout odds <topic> --json` (`scout:read`)
23. `pack.ticker.dossier`: `cbk pack +ticker <ticker> --json` (`pack:read`, shortcut)
24. `pack.story.build`: `cbk pack +story <query> --json` (`pack:read`, shortcut)
25. `pack.variant.analyze`: `cbk pack +variant <thesis> [--tickers <tickers...>] --json` (`pack:read`, shortcut)
26. `calendar.events.upcoming`: `cbk calendar upcoming [--tickers <tickers...>] [--days 14] [--limit 20] --json` (`calendar:read`)
27. `calendar.macro.list`: `cbk calendar macro [--days 14] [--limit 20] --json` (`calendar:read`)
28. `me.watchlist.get`: `cbk me watchlist [--limit 50] --json` (`me:read`)
29. `me.cues.list`: `cbk me cues [--limit 20] [--cursor <c>] --json` (`me:read`)
30. `watch.plan.compile`: `cbk watch compile <text> [--sym <ticker>] --json` (`watch:read`)
31. `watch.records.list`: `cbk watch list [--limit 20] --json` (`watch:read`)
32. `watch.item.create`: `cbk watch create [--sym <t>] [--capability <c>] [--params <json>] [--plan <json>] [--thought-id <id>] [--text <txt>] [--yes] --json` (`watch:write`, `high-risk-write`)
33. `watch.item.stop`: `cbk watch stop <todoId> [--yes] --json` (`watch:write`, `high-risk-write`)

## 3. Envelope & Exit Codes

- **`exit 0` (stdout)**: `{ "ok": true, "identity": "user", "data": ..., "citations": [...], "warnings": [...], "meta": { "method": "...", "asOf": "...", "accessTier": "..." } }`
- **`exit 10` (stderr)**: `CONFIRMATION_REQUIRED` (`high-risk-write` missing `--yes`). Ask the user for explicit confirmation before adding `--yes`.
- **`exit 2` (stderr)**:
  - `CLI_AUTH_REQUIRED` / `ACCESS_TOKEN_EXPIRED` / `REFRESH_TOKEN_REUSED`: run Split-Flow `cbk auth login --no-wait --json`, display `verificationUrl` + `userCode`, wait for user confirmation, then run `cbk auth login --complete --json`.
  - `SUBSCRIPTION_REQUIRED`: direct user to `<web_origin>/cli/auth` to activate Pro membership with stablecoins.
  - `INSUFFICIENT_SCOPE`: step up with `cbk auth login --no-wait --scope <missing> --json`.
- **`exit 1` (stderr)**: Validation, `RATE_LIMITED`, `DAILY_QUOTA_EXCEEDED`, `CLI_DISABLED`, or network transport error.
