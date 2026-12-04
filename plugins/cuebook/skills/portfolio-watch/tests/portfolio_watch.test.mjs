import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  CliError,
  STATE_SCHEMA,
  applyAck,
  lookbackFloorMs,
  parseHoldings,
  parseInterval,
  readNotifyEnv,
  runPoll,
} from "../scripts/portfolio_watch.mjs";

const SCRIPT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "scripts",
  "portfolio_watch.mjs",
);
const NOW = new Date("2026-12-04T12:00:00.000Z");

function baseState() {
  return {
    schema: STATE_SCHEMA,
    server: null,
    interval: "4h",
    intervalMinutes: 240,
    channel: "chat",
    language: null,
    moveThresholdPct: { equity: 4, crypto: 6 },
    holdings: [
      { symbol: "NVDA", quantity: 10, costBasis: 100, assetId: 57, assetClass: "equity", lastPrice: null },
      { symbol: "BTC", quantity: null, costBasis: null, assetId: 1, assetClass: "crypto", lastPrice: null },
    ],
    lastCheckedAt: null,
    ticks: 0,
    seen: {},
  };
}

function quote(symbol, assetId, assetClass, price, prevClose) {
  return {
    symbol,
    assetId,
    assetClass,
    displayName: symbol,
    quote: {
      price: String(price),
      prevClose: String(prevClose),
      changePct: ((price - prevClose) / prevClose) * 100,
      currency: "USD",
      observedAt: "2026-12-04T11:59:00.000Z",
      displayState: "regular",
      dailyCloses: { latest: { closeAt: "2026-12-04T00:00:00.000Z" } },
    },
  };
}

function world(overrides = {}) {
  return {
    quotes: [quote("NVDA", 57, "equity", 150, 149), quote("BTC", 1, "crypto", 51000, 52000)],
    briefs: {
      NVDA: {
        headline: "Hearing fallout",
        updatedAt: "2026-12-04T04:00:00Z",
        progress: [{ id: "n-1", text: "Lawmakers pressed the CEO.", lastReinforcedAt: "2026-12-04T03:00:00Z", sourceCount: 3 }],
        bullish: [],
        bearish: [{ id: "n-2", text: "Export rules may tighten.", lastReinforcedAt: "2026-12-04T02:00:00Z", sourceCount: 2 }],
      },
      BTC: null,
    },
    filings: {
      NVDA: [
        { id: "f-new", publishedAt: "2026-12-04T09:00:00Z", title: "8-K: executive change", kind: "exec", formType: "8-K" },
        { id: "f-old", publishedAt: "2026-11-01T09:00:00Z", title: "10-Q", kind: "quarter", formType: "10-Q" },
      ],
    },
    insiders: { NVDA: [{ id: "i-planned", planned: true, filedAt: "2026-12-04T01:00:00Z", side: "sell" }] },
    shifts: {
      BTC: [
        { settlementId: "s-1", displayName: "Alpha", fromDirection: "bullish", closedAt: "2026-12-04T08:00:00Z" },
        { settlementId: "s-2", displayName: "Beta", fromDirection: "bullish", closedAt: "2026-12-04T07:00:00Z" },
      ],
    },
    macro: [
      { releaseKey: "m-1", title: "Jobs report", status: "scheduled", scheduledAt: "2026-12-04T13:30:00Z" },
      { releaseKey: "m-2", title: "ISM", status: "reported", scheduledAt: "2026-12-03T15:00:00Z", expectationOutcome: "above" },
      { releaseKey: "m-3", title: "CPI", status: "scheduled", scheduledAt: "2026-12-10T13:30:00Z" },
    ],
    hot: [
      {
        title: "AI capex",
        assetIds: [57, 999],
        events: [{ id: "e-1", title: "Grid cost bill", occurredAt: "2026-12-04T02:20:00Z", direction: "against" }],
      },
      { title: "Unrelated", assetIds: [4242], events: [{ id: "e-2", title: "Other", occurredAt: "2026-12-04T02:20:00Z" }] },
    ],
    ...overrides,
  };
}

function fakeCbk(data, calls = []) {
  return (args) => {
    calls.push(args.join(" "));
    const [domain, action] = args;
    const symbol = args.includes("--sym") ? args[args.indexOf("--sym") + 1] : args[2];
    if (domain === "market" && action === "quote") return { data: { items: data.quotes } };
    if (domain === "assets" && action === "profile") return { data: { brief: data.briefs[symbol] ?? null } };
    if (domain === "filings") return { data: { items: data.filings[symbol] ?? [] } };
    if (domain === "smart") return { data: { items: data.insiders[symbol] ?? [] } };
    if (domain === "kol") return { data: { items: data.shifts[symbol] ?? [] } };
    if (domain === "calendar" && action === "macro") return { data: { items: data.macro } };
    if (domain === "calendar" && action === "upcoming") return { data: { items: [] } };
    if (domain === "scout" && action === "hot") return { data: { items: data.hot } };
    throw new CliError(`unexpected call ${args.join(" ")}`, 1, "UNEXPECTED_CALL");
  };
}

const kinds = (report) => [
  ...report.holdings.flatMap((holding) => holding.items.map((item) => `${holding.symbol}:${item.kind}`)),
  ...report.portfolio.items.map((item) => item.kind),
].sort();

test("parses holdings with optional quantity and cost basis", () => {
  assert.deepEqual(parseHoldings("nvda:10@120.5, TSLA:5,BTC"), [
    { symbol: "NVDA", quantity: 10, costBasis: 120.5 },
    { symbol: "TSLA", quantity: 5, costBasis: null },
    { symbol: "BTC", quantity: null, costBasis: null },
  ]);
  assert.throws(() => parseHoldings("NVDA,NVDA"), /Duplicate holding/u);
  assert.throws(() => parseHoldings("NV DA"), /Cannot read holding/u);
});

test("parses polling intervals and rejects sub-15-minute cadences", () => {
  assert.equal(parseInterval("4h"), 240);
  assert.equal(parseInterval("daily"), 1440);
  assert.equal(parseInterval("30m"), 30);
  assert.throws(() => parseInterval("5m"), /at least 15m/u);
  assert.throws(() => parseInterval("soon"), /must look like/u);
});

test("first poll returns a 24-hour baseline and only uses non-heavy read methods", () => {
  const calls = [];
  const report = runPoll(baseState(), fakeCbk(world(), calls), NOW);
  assert.equal(report.firstRun, true);
  assert.equal(report.since, "2026-12-03T12:00:00.000Z");
  assert.deepEqual(kinds(report), [
    "NVDA:brief_bearish",
    "NVDA:brief_progress",
    "NVDA:filing",
    "macro_reported",
    "macro_upcoming",
    "narrative_event",
  ]);
  const btc = report.holdings.find((holding) => holding.symbol === "BTC");
  assert.deepEqual(
    { total: btc.kolReversals.total, closedBullish: btc.kolReversals.closedBullish },
    { total: 2, closedBullish: 2 },
  );
  assert.deepEqual(report.coverage, [{ symbol: "BTC", issue: "NO_ASSET_BRIEF" }]);
  const nvda = report.holdings.find((holding) => holding.symbol === "NVDA");
  assert.equal(nvda.positionValue, 1500);
  assert.equal(nvda.unrealizedPnlPct, 50);
  assert.ok(!calls.some((call) => /^(?:pack|scout cues|scout web|scout odds)\b/u.test(call)));
  assert.ok(!calls.some((call) => call.startsWith("filings list BTC") || call.startsWith("smart insiders BTC")));
});

test("acknowledged items never come back, and only genuinely new items surface next tick", () => {
  const state = baseState();
  const first = runPoll(state, fakeCbk(world()), NOW);
  applyAck(state, first.pending, NOW.getTime());
  assert.equal(state.lastCheckedAt, NOW.toISOString());
  assert.equal(state.holdings[0].lastPrice, 150);

  const later = new Date("2026-12-04T16:00:00.000Z");
  const quiet = runPoll(state, fakeCbk(world()), later);
  assert.equal(quiet.candidateCount, 0);
  assert.deepEqual(kinds(quiet), []);

  const next = world();
  next.briefs.NVDA.progress.unshift({
    id: "n-3",
    text: "A new export license was granted.",
    lastReinforcedAt: "2026-12-04T15:30:00Z",
    sourceCount: 2,
  });
  // A reinforced, already-seen note must stay silent.
  next.briefs.NVDA.bearish[0].lastReinforcedAt = "2026-12-04T15:45:00Z";
  const fresh = runPoll(state, fakeCbk(next), later);
  assert.deepEqual(kinds(fresh), ["NVDA:brief_progress"]);
  assert.equal(fresh.holdings[0].items[0].key, "brief:n-3");
});

test("an unacknowledged poll is repeated instead of being lost", () => {
  const state = baseState();
  const first = runPoll(state, fakeCbk(world()), NOW);
  const retry = runPoll(state, fakeCbk(world()), new Date("2026-12-04T12:05:00.000Z"));
  assert.deepEqual(kinds(retry), kinds(first));
});

test("price moves alert once per threshold bucket per day", () => {
  const state = baseState();
  const dropped = world({ quotes: [quote("NVDA", 57, "equity", 142, 149), quote("BTC", 1, "crypto", 51000, 52000)] });
  const first = runPoll(state, fakeCbk(dropped), NOW);
  const move = first.holdings[0].items.find((item) => item.kind === "price_move");
  assert.equal(move.key, "move:NVDA:2026-12-04:-1");
  applyAck(state, first.pending, NOW.getTime());

  const same = runPoll(state, fakeCbk(dropped), new Date("2026-12-04T13:00:00.000Z"));
  assert.ok(!same.holdings[0].items.some((item) => item.kind === "price_move"));

  const deeper = world({ quotes: [quote("NVDA", 57, "equity", 135, 149), quote("BTC", 1, "crypto", 51000, 52000)] });
  const second = runPoll(state, fakeCbk(deeper), new Date("2026-12-04T14:00:00.000Z"));
  assert.equal(
    second.holdings[0].items.find((item) => item.kind === "price_move").key,
    "move:NVDA:2026-12-04:-2",
  );
});

test("authentication failures abort the poll with exit code 2; other failures are reported", () => {
  const denied = () => {
    throw new CliError("cbk market quote failed (CLI_AUTH_REQUIRED).", 2, "CLI_AUTH_REQUIRED");
  };
  assert.throws(() => runPoll(baseState(), denied, NOW), (error) => error.exitCode === 2);

  const flaky = (args) => {
    if (args[0] === "kol") throw new CliError("cbk kol shifts failed (UPSTREAM).", 1, "UPSTREAM");
    return fakeCbk(world())(args);
  };
  const report = runPoll(baseState(), flaky, NOW);
  assert.equal(report.errors.length, 2);
  assert.ok(report.errors.every((entry) => entry.reason === "UPSTREAM"));
});

test("later ticks look back to the last check with a two-hour overlap, capped at seven days", () => {
  const state = baseState();
  state.lastCheckedAt = "2026-12-04T08:00:00.000Z";
  assert.equal(new Date(lookbackFloorMs(state, NOW.getTime())).toISOString(), "2026-12-04T06:00:00.000Z");
  state.lastCheckedAt = "2026-10-01T00:00:00.000Z";
  assert.equal(new Date(lookbackFloorMs(state, NOW.getTime())).toISOString(), "2026-11-27T12:00:00.000Z");
});

test("the CLI refuses to poll before init and never sends Telegram without user-owned credentials", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "portfolio-watch-"));
  const env = { ...process.env, CUEBOOK_PORTFOLIO_WATCH_HOME: home };
  delete env.TELEGRAM_BOT_TOKEN;
  delete env.TELEGRAM_CHAT_ID;
  try {
    const poll = spawnSync(process.execPath, [SCRIPT, "poll"], { env, encoding: "utf8" });
    assert.equal(poll.status, 1);
    assert.equal(JSON.parse(poll.stdout).error.reason, "NOT_INITIALIZED");

    const notify = spawnSync(process.execPath, [SCRIPT, "notify", "--channel", "telegram"], {
      env,
      encoding: "utf8",
      input: "hello",
    });
    assert.equal(notify.status, 3);
    assert.equal(JSON.parse(notify.stdout).error.reason, "TELEGRAM_NOT_CONFIGURED");

    if (process.platform !== "win32") {
      const file = path.join(home, "notify.env");
      fs.writeFileSync(file, "TELEGRAM_BOT_TOKEN=placeholder\nTELEGRAM_CHAT_ID=1\n", { mode: 0o644 });
      assert.throws(
        () => readNotifyEnv({ CUEBOOK_PORTFOLIO_WATCH_HOME: home }),
        (error) => error.reason === "NOTIFY_ENV_PERMISSIONS",
      );
      fs.chmodSync(file, 0o600);
      assert.equal(readNotifyEnv({ CUEBOOK_PORTFOLIO_WATCH_HOME: home }).TELEGRAM_CHAT_ID, "1");
    }
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
});
