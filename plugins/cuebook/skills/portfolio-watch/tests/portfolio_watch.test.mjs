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
  applyCards,
  compactStructure,
  runBaseline,
  levelCandidates,
  lookbackFloorMs,
  makeLimiter,
  parseHoldings,
  planHoldings,
  referenceLevels,
  parseInterval,
  readNotifyEnv,
  runPoll,
  upcomingCandidates,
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
    stances: { NVDA: { bullishCount: 60, bearishCount: 40 }, BTC: { bullishCount: 70, bearishCount: 30 } },
    flow: { NVDA: { putCallOiRatio: 0.8 }, BTC: { fundingAnnualPct: 11 } },
    cards: {
      NVDA: [
        { id: "c-1", cardKind: "synthesized_event", title: "Hearing recap", summary: "Three hours of testimony.", occurredAt: "2026-12-04T10:00:00Z", symbols: ["NVDA", "AMD"] },
        { id: "c-2", cardKind: "kol_view", title: "", summary: "Someone: I think it goes up.", occurredAt: "2026-12-04T11:00:00Z", symbols: ["NVDA"] },
      ],
    },
    technicals: {
      NVDA: {
        asOfDay: "2026-12-03", trend: "falling", lastClose: 149, sma20: 159, sma50: 196, sma200: 202, rsi14: 39.2, atrPct: 5.5,
        supports: [{ label: "S1", low: 140, high: 144, touches: 3 }],
        resistances: [{ label: "R1", low: 158, high: 165, touches: 2 }],
        closeHistory: [{ day: "a", close: 240 }, { day: "b", close: 125 }, { day: "c", close: 149 }],
        chart: { bars: new Array(75).fill({ close: 1 }) },
      },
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
    if (domain === "kol") return { data: data.stances[symbol] ?? {} };
    if (domain === "market" && action === "flow") return { data: data.flow[symbol] ?? {} };
    if (domain === "market" && action === "technicals") return { data: { structure: data.technicals[symbol] ?? null } };
    if (domain === "scout" && action === "cues") return { data: { items: data.cards[symbol] ?? [] } };
    if (domain === "assets" && action === "financials") return { data: { quarterly: [], recentEarnings: [], valuation: {} } };
    if (domain === "assets" && action === "chain") return { data: { relationships: [{ peerSymbol: "CRWV", relationKind: "customer" }] } };
    if (domain === "smart" && action === "holders") return { data: { shareholders: { institutional: { items: [], totalHolderCount: 0, latestReportQuarter: null } } } };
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

test("parses holdings with optional quantity and cost basis", async () => {
  assert.deepEqual(parseHoldings("nvda:10@120.5, TSLA:5,BTC"), [
    { symbol: "NVDA", quantity: 10, costBasis: 120.5 },
    { symbol: "TSLA", quantity: 5, costBasis: null },
    { symbol: "BTC", quantity: null, costBasis: null },
  ]);
  assert.throws(() => parseHoldings("NVDA,NVDA"), /Duplicate holding/u);
  assert.throws(() => parseHoldings("NV DA"), /Cannot read holding/u);
});

test("parses polling intervals and rejects sub-15-minute cadences", async () => {
  assert.equal(parseInterval("4h"), 240);
  assert.equal(parseInterval("daily"), 1440);
  assert.equal(parseInterval("30m"), 30);
  assert.throws(() => parseInterval("5m"), /at least 15m/u);
  assert.throws(() => parseInterval("soon"), /must look like/u);
});

test("first poll mixes official, media, and digest sources and drops single commentator posts", async () => {
  const calls = [];
  const report = await runPoll(baseState(), fakeCbk(world(), calls), NOW);
  assert.equal(report.firstRun, true);
  assert.equal(report.since, "2026-12-03T12:00:00.000Z");
  assert.deepEqual(kinds(report), [
    "NVDA:brief_bearish",
    "NVDA:brief_progress",
    "NVDA:event_card",
    "NVDA:filing",
    "macro_reported",
    "macro_upcoming",
    "narrative_event",
  ]);
  const nvda = report.holdings.find((holding) => holding.symbol === "NVDA");
  assert.equal(nvda.items.find((item) => item.kind === "event_card").key, "card:c-1");
  assert.equal(nvda.items.find((item) => item.kind === "filing").urgent, true);
  assert.ok(nvda.items.every((item) => !("sourceUrl" in item)));
  assert.deepEqual(nvda.rebaseDue, ["NO_BASELINE"]);
  assert.equal(nvda.positionValue, 1500);
  assert.equal(nvda.unrealizedPnlPct, 50);
  assert.deepEqual(report.sourceMix, { market: 0, official: 3, media: 1, digest: 3 });
  assert.deepEqual(report.coverage, [{ symbol: "BTC", issue: "NO_ASSET_BRIEF" }]);
  assert.ok(!calls.some((call) => /^(?:pack|scout web|scout odds)\b/u.test(call)));
  assert.ok(!calls.some((call) => call.startsWith("filings list BTC") || call.startsWith("smart insiders BTC")));
});

test("event cards are read only where something moved, inside per-check and daily ceilings", async () => {
  const cuesOf = (calls) => calls.filter((call) => call.startsWith("scout cues")).map((call) => call.split(" ")[3]);
  const moved = world({ quotes: [quote("NVDA", 57, "equity", 139, 149), quote("BTC", 1, "crypto", 51000, 52000)] });
  const state = baseState();
  state.heavyPerTick = 1;

  // First check: NVDA has a new filing and outranks BTC's routine read.
  const first = [];
  const r1 = await runPoll(state, fakeCbk(world(), first), NOW);
  assert.deepEqual(cuesOf(first), ["NVDA"]);
  assert.ok(r1.coverage.some((entry) => entry.symbol === "BTC" && entry.issue === "EVENT_CARDS_SKIPPED_THIS_TICK"));
  assert.deepEqual(r1.heavyUsage, { day: "2026-12-04", count: 1 });
  state.heavyUsage = r1.heavyUsage;
  state.cardSweptAt = r1.cardSweptAt;
  applyAck(state, r1.pending, NOW.getTime());

  // Quiet second check: nothing new on NVDA; BTC was never read, so it gets its routine read.
  const t2 = new Date("2026-12-04T13:00:00.000Z");
  const second = [];
  const r2 = await runPoll(state, fakeCbk(world(), second), t2);
  assert.deepEqual(cuesOf(second), ["BTC"]);
  state.heavyUsage = r2.heavyUsage;
  state.cardSweptAt = { ...state.cardSweptAt, ...r2.cardSweptAt };
  applyAck(state, r2.pending, t2.getTime());

  // Nothing moved anywhere: no heavy call and nothing to report about coverage.
  const third = [];
  const r3 = await runPoll(state, fakeCbk(world(), third), new Date("2026-12-04T14:00:00.000Z"));
  assert.deepEqual(cuesOf(third), []);
  assert.equal(r3.heavyUsage.count, 2);
  assert.ok(r3.coverage.every((entry) => !entry.issue.startsWith("EVENT_CARDS")));

  // A price move triggers a read again.
  const fourth = [];
  await runPoll(state, fakeCbk(moved, fourth), new Date("2026-12-04T15:00:00.000Z"));
  assert.deepEqual(cuesOf(fourth), ["NVDA"]);

  // The daily ceiling keeps the watch from draining the account's heavy quota.
  state.heavyDailyBudget = 2;
  const fifth = [];
  const r5 = await runPoll(state, fakeCbk(moved, fifth), new Date("2026-12-04T15:05:00.000Z"));
  assert.deepEqual(cuesOf(fifth), []);
  assert.ok(r5.coverage.some((entry) => entry.symbol === "NVDA" && entry.issue === "EVENT_CARDS_DAILY_BUDGET_SPENT"));

  // Yesterday's usage does not count against today.
  state.heavyDailyBudget = 60;
  state.heavyUsage = { day: "2026-12-03", count: 99 };
  assert.equal((await runPoll(state, fakeCbk(moved), new Date("2026-12-04T15:10:00.000Z"))).heavyUsage.count, 1);
});

test("init edits keep stored quantity and cost, and add or remove single holdings", () => {
  const stored = [
    { symbol: "NVDA", quantity: 40, costBasis: 118 },
    { symbol: "TSLA", quantity: 15, costBasis: null },
  ];
  assert.deepEqual(planHoldings(stored, { add: "XAUUSD" }), [
    { symbol: "NVDA", quantity: 40, costBasis: 118 },
    { symbol: "TSLA", quantity: 15, costBasis: null },
    { symbol: "XAUUSD", quantity: null, costBasis: null },
  ]);
  assert.deepEqual(planHoldings(stored, { remove: "tsla" }), [{ symbol: "NVDA", quantity: 40, costBasis: 118 }]);
  assert.deepEqual(planHoldings(stored, { holdings: "NVDA,BTC:0.35" }), [
    { symbol: "NVDA", quantity: 40, costBasis: 118 },
    { symbol: "BTC", quantity: 0.35, costBasis: null },
  ]);
  assert.equal(planHoldings(stored, { interval: "1h" }), null);
  assert.throws(() => planHoldings(stored, { remove: "NVDA,TSLA" }), /At least one holding/u);
  assert.throws(() => planHoldings([], { add: "NVDA" }), (error) => error.reason === "NOT_INITIALIZED");
});

test("level crosses: resting on a level is not a blind spot, resistance breaks above the zone top", () => {
  const levels = [{ name: "support S1", price: 140 }, { name: "resistance R1", price: 165.41 }];
  const crossed = (from, to) => levelCandidates("NVDA", levels, from, to, "d").map((item) => `${item.level}:${item.direction}`);
  assert.deepEqual(crossed(145, 140), []);
  assert.deepEqual(crossed(140, 135), ["support S1:below"]);
  assert.deepEqual(crossed(160, 162), []);
  assert.deepEqual(crossed(160, 166), ["resistance R1:above"]);
  assert.deepEqual(
    referenceLevels({ supports: [{ label: "S1", low: 140, high: 144 }], resistances: [{ label: "R1", low: 158.84, high: 165.41 }] }, null)
      .map((level) => level.price),
    [140, 165.41],
  );
});

test("date-only corporate events are read as that day, with the event type as the label", () => {
  const items = [{ id: "e1", symbol: "NVDA", eventType: "earnings", title: null, scheduledDate: "2026-12-04", scheduledAt: null }];
  const [event] = upcomingCandidates(items, new Set(["NVDA"]), NOW.getTime());
  assert.equal(event.key, "event:e1:day-before");
  assert.equal(event.text, "earnings");
});

test("cold-start baseline compacts every structured source and sets per-holding references", async () => {
  const state = baseState();
  const report = await runBaseline(state, fakeCbk(world()), NOW);
  const nvda = report.holdings.find((holding) => holding.symbol === "NVDA");
  assert.equal(nvda.priceStructure.oneYearHigh, 240);
  assert.equal(nvda.priceStructure.pctBelowOneYearHigh, 37.9);
  assert.ok(!("chart" in nvda.priceStructure) && !("closeHistory" in nvda.priceStructure));
  assert.deepEqual(nvda.valueChain, [{ symbol: "CRWV", relation: "customer" }]);
  assert.deepEqual(nvda.commentatorPositioning, { bullish: 60, bearish: 40 });
  assert.equal(nvda.flow.fundingAnnualPct, null);
  assert.ok(JSON.stringify(report).length < 8000);
  // A move must exceed the holding's own daily range (ATR 5.5%) rather than the 4% class default.
  assert.equal(state.holdings[0].moveThresholdPct, 5.5);
  assert.deepEqual(
    state.holdings[0].reference.levels.map((level) => level.name),
    ["support S1", "resistance R1", "200-day average", "one-year low", "your cost"],
  );
  assert.equal(compactStructure(null), null);
});

test("increments are judged against the baseline: level crosses, positioning shifts, and told-log compaction", async () => {
  const state = baseState();
  await runBaseline(state, fakeCbk(world()), NOW);
  applyCards(state, {
    NVDA: { state: "Down 37% from the high after the hearing.", watchpoints: ["Loses support S1 at 140", "10-Q filed on time"], thesis: "AI capex", related: ["CRWV"] },
  }, NOW);
  const first = await runPoll(state, fakeCbk(world()), NOW);
  assert.deepEqual(first.holdings[0].baseline.watchpoints, ["Loses support S1 at 140", "10-Q filed on time"]);
  assert.deepEqual(first.holdings[0].rebaseDue, []);
  applyAck(state, first.pending, NOW.getTime(), { NVDA: "Told: hearing fallout and the 8-K." });
  assert.equal(state.holdings[0].told.length, 1);

  const later = new Date("2026-12-04T16:00:00.000Z");
  const moved = world({
    quotes: [quote("NVDA", 57, "equity", 139, 149), quote("BTC", 1, "crypto", 51000, 52000)],
    stances: { NVDA: { bullishCount: 45, bearishCount: 55 }, BTC: { bullishCount: 70, bearishCount: 30 } },
    flow: { NVDA: { putCallOiRatio: 1.2 }, BTC: { fundingAnnualPct: -3 } },
  });
  const second = await runPoll(state, fakeCbk(moved), later);
  const nvdaKinds = second.holdings[0].items.map((item) => item.kind).sort();
  assert.deepEqual(nvdaKinds, ["flow_shift", "level_cross", "price_move", "sentiment_shift"]);
  assert.equal(second.holdings[0].items.find((item) => item.kind === "level_cross").level, "support S1");
  assert.deepEqual(second.holdings[1].items.map((item) => item.kind), ["flow_shift"]);
  assert.deepEqual(second.holdings[0].alreadyTold.map((entry) => entry.text), ["Told: hearing fallout and the 8-K."]);
  applyAck(state, second.pending, later.getTime());
  assert.deepEqual(state.holdings[0].reference.sentiment, { bull: 45, bear: 55 });
  const third = await runPoll(state, fakeCbk(moved), new Date("2026-12-04T17:00:00.000Z"));
  assert.equal(third.candidateCount, 0);

  state.holdings[0].told = new Array(8).fill({ at: NOW.toISOString(), text: "x" });
  assert.deepEqual((await runPoll(state, fakeCbk(moved), later)).holdings[0].rebaseDue, ["TOLD_LOG_FULL"]);
  applyCards(state, { NVDA: { state: "Rewritten.", watchpoints: [] } }, later);
  assert.equal(state.holdings[0].told.length, 0);
  assert.equal(state.holdings[0].card.thesis, "AI capex");
  assert.throws(() => applyCards(state, { NVDA: { watchpoints: [] } }), (error) => error.reason === "CARD_INVALID");
});

test("acknowledged items never come back, and only genuinely new items surface next tick", async () => {
  const state = baseState();
  const first = await runPoll(state, fakeCbk(world()), NOW);
  applyAck(state, first.pending, NOW.getTime());
  assert.equal(state.lastCheckedAt, NOW.toISOString());
  assert.equal(state.holdings[0].lastPrice, 150);

  const later = new Date("2026-12-04T16:00:00.000Z");
  const quiet = await runPoll(state, fakeCbk(world()), later);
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
  const fresh = await runPoll(state, fakeCbk(next), later);
  assert.deepEqual(kinds(fresh), ["NVDA:brief_progress"]);
  assert.equal(fresh.holdings[0].items[0].key, "brief:n-3");
});

test("an unacknowledged poll is repeated instead of being lost", async () => {
  const state = baseState();
  const first = await runPoll(state, fakeCbk(world()), NOW);
  const retry = await runPoll(state, fakeCbk(world()), new Date("2026-12-04T12:05:00.000Z"));
  assert.deepEqual(kinds(retry), kinds(first));
});

test("price moves alert once per threshold bucket per day", async () => {
  const state = baseState();
  const dropped = world({ quotes: [quote("NVDA", 57, "equity", 142, 149), quote("BTC", 1, "crypto", 51000, 52000)] });
  const first = await runPoll(state, fakeCbk(dropped), NOW);
  const move = first.holdings[0].items.find((item) => item.kind === "price_move");
  assert.equal(move.key, "move:NVDA:2026-12-04:-1");
  applyAck(state, first.pending, NOW.getTime());

  const same = await runPoll(state, fakeCbk(dropped), new Date("2026-12-04T13:00:00.000Z"));
  assert.ok(!same.holdings[0].items.some((item) => item.kind === "price_move"));

  const deeper = world({ quotes: [quote("NVDA", 57, "equity", 135, 149), quote("BTC", 1, "crypto", 51000, 52000)] });
  const second = await runPoll(state, fakeCbk(deeper), new Date("2026-12-04T14:00:00.000Z"));
  assert.equal(
    second.holdings[0].items.find((item) => item.kind === "price_move").key,
    "move:NVDA:2026-12-04:-2",
  );
});

test("authentication failures abort the poll with exit code 2; other failures are reported", async () => {
  const denied = () => {
    throw new CliError("cbk market quote failed (CLI_AUTH_REQUIRED).", 2, "CLI_AUTH_REQUIRED");
  };
  await assert.rejects(runPoll(baseState(), denied, NOW), (error) => error.exitCode === 2);

  const flaky = (args) => {
    if (args[0] === "kol") throw new CliError("cbk kol stances failed (UPSTREAM).", 1, "UPSTREAM");
    return fakeCbk(world())(args);
  };
  const report = await runPoll(baseState(), flaky, NOW);
  assert.equal(report.errors.length, 2);
  assert.ok(report.errors.every((entry) => entry.reason === "UPSTREAM"));
});

test("later ticks look back to the last check with a two-hour overlap, capped at seven days", async () => {
  const state = baseState();
  state.lastCheckedAt = "2026-12-04T08:00:00.000Z";
  assert.equal(new Date(lookbackFloorMs(state, NOW.getTime())).toISOString(), "2026-12-04T06:00:00.000Z");
  state.lastCheckedAt = "2026-10-01T00:00:00.000Z";
  assert.equal(new Date(lookbackFloorMs(state, NOW.getTime())).toISOString(), "2026-11-27T12:00:00.000Z");
});

test("the limiter bounds concurrency and starts per window", async () => {
  let active = 0;
  let peak = 0;
  const starts = [];
  const limit = makeLimiter(2, 3, 300);
  const task = () => limit(async () => {
    starts.push(Date.now());
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, 20));
    active -= 1;
  });
  await Promise.all([task(), task(), task(), task()]);
  assert.equal(peak, 2);
  // The fourth start waits for the 300 ms window opened by the first.
  assert.ok(starts[3] - starts[0] >= 290);
});

test("commodities and crypto skip filings, insiders, holders, financials, and the value chain", async () => {
  const state = baseState();
  state.holdings.push({ symbol: "XAUUSD", quantity: null, costBasis: null, assetId: 191, assetClass: "commodity", lastPrice: null });
  const data = world({
    quotes: [...world().quotes, quote("XAUUSD", 191, "commodity", 3630, 3720)],
  });
  data.stances.XAUUSD = { bullishCount: 10, bearishCount: 5 };
  data.flow.XAUUSD = {};
  const calls = [];
  await runBaseline(state, fakeCbk(data, calls), NOW);
  await runPoll(state, fakeCbk(data, calls), NOW);
  const corporate = /^(?:filings list|smart insiders|smart holders|assets financials|assets chain) (?:XAUUSD|BTC)\b/u;
  assert.deepEqual(calls.filter((call) => corporate.test(call)), []);
  assert.ok(calls.some((call) => call.startsWith("filings list NVDA")));
});

test("through a symlinked install the CLI still runs, reuses cold-start reads, and retries once on a rate limit", { skip: process.platform === "win32" }, () => {
  const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "portfolio-watch-cli-"));
  try {
    const log = path.join(sandbox, "calls.log");
    const fakeBin = path.join(sandbox, "cbk");
    fs.writeFileSync(fakeBin, `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2).filter((arg) => arg !== "--json");
fs.appendFileSync(${JSON.stringify(log)}, args.join(" ") + "\\n");
const [domain, action, target] = args;
const out = (data) => { process.stdout.write(JSON.stringify({ ok: true, data })); };
if (domain === "scout" && action === "hot") {
  const marker = ${JSON.stringify(path.join(sandbox, "limited"))};
  if (!fs.existsSync(marker)) {
    fs.writeFileSync(marker, "1");
    process.stdout.write(JSON.stringify({ ok: false, error: { code: "RATE_LIMITED", retryAfterSeconds: 1 } }));
    process.exit(1);
  }
  out({ items: [] });
} else if (domain === "market" && action === "quote") {
  out({ items: args.slice(2).filter((s) => !s.startsWith("--")).map((symbol, i) => ({ symbol, assetId: i + 1, assetClass: symbol === "BTC" ? "crypto" : "equity", displayName: symbol, quote: { price: "100", prevClose: "99", changePct: 1, observedAt: new Date().toISOString() } })) });
} else {
  out({ items: [], brief: null, structure: null, relationships: [], shareholders: null });
}
`, { mode: 0o755 });
    const linkedSkill = path.join(sandbox, "linked-skill");
    fs.symlinkSync(path.dirname(path.dirname(SCRIPT)), linkedSkill);
    const linkedScript = path.join(linkedSkill, "scripts", "portfolio_watch.mjs");
    const env = { ...process.env, CUEBOOK_PORTFOLIO_WATCH_HOME: path.join(sandbox, "home"), CBK_BIN: fakeBin };
    const run = (...args) => {
      const result = spawnSync(process.execPath, [linkedScript, ...args], { env, encoding: "utf8" });
      assert.equal(result.status, 0, result.stdout + result.stderr);
      assert.ok(result.stdout.trim().length > 0, `no output from ${args[0]}`);
      return JSON.parse(result.stdout);
    };
    run("init", "--holdings", "NVDA,BTC");
    run("baseline");
    const tick = run("poll");
    assert.equal(tick.ok, true);
    const calls = fs.readFileSync(log, "utf8").trim().split("\n");
    assert.equal(calls.filter((call) => call === "assets profile NVDA").length, 1);
    assert.equal(calls.filter((call) => call === "kol stances NVDA --limit 1").length, 1);
    assert.equal(calls.filter((call) => call.startsWith("scout hot")).length, 2);
    assert.equal(calls.filter((call) => call.startsWith("filings list BTC")).length, 0);
  } finally {
    fs.rmSync(sandbox, { recursive: true, force: true });
  }
});

test("the CLI refuses to poll before init and never sends Telegram without user-owned credentials", async () => {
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
