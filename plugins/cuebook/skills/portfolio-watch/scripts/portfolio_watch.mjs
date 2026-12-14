#!/usr/bin/env node
// Portfolio Watch collector and dedup ledger.
//
// Zero-dependency helper for the portfolio-watch Skill. It keeps the user's
// holdings, a compact per-holding baseline, and a "seen" ledger on the local
// disk. `baseline` builds a multi-source cold-start dossier (business,
// financials, price structure, flow, ownership, filings, value chain) and
// compacts it to a few kilobytes; `poll` sweeps non-heavy read-only Cuebook
// OpenCLI (`cbk`) methods and prints only what changed against that baseline
// and has not been shown yet. The agent judges and writes; `remember` stores
// its compact state card and `ack` records what was seen and told.
//
// The helper never reads, prints, or stores Cuebook tokens: authentication is
// owned by `cbk`. Quantities and cost basis stay in the local state file and
// are never sent to any server; only ticker symbols reach Cuebook.

import { execFile } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const STATE_SCHEMA = "cuebook-portfolio-watch-state-v1";
export const DEFAULT_MOVE_THRESHOLD_PCT = Object.freeze({ equity: 4, crypto: 6 });
const FIRST_RUN_LOOKBACK_HOURS = 24;
const OVERLAP_HOURS = 2;
const MAX_LOOKBACK_DAYS = 7;
const SEEN_RETENTION_DAYS = 45;
const UPCOMING_HORIZON_HOURS = 24;
const EARNINGS_HORIZON_DAYS = 7;
const BRIEF_NOTE_LIMIT_PER_KIND = 5;
// `scout cues` draws on the account's heavy daily quota (100 by default), which
// the user's own research shares. Keep the watch to a bounded slice of it.
const DEFAULT_HEAVY_DAILY_BUDGET = 60;
const heavyUsedToday = (state, day) => (state.heavyUsage?.day === day ? state.heavyUsage.count : 0);
const DIGEST_OPINION_NOTES_SHOWN = 2;
const CARD_MAX_AGE_DAYS = 14;
const TOLD_LOG_LIMIT = 12;
const TOLD_REBASE_AT = 8;
const SENTIMENT_SHIFT_POINTS = 10;
const SENTIMENT_MIN_SAMPLE = 20;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
// Calls run a few at a time. The per-minute ceiling is half of the default
// per-token read limit (`readRpmLimit` 120 in `cbk whoami --json`), so a check
// never crowds out the user's own reads and never trips the server limit.
const DEFAULT_CONCURRENCY = 4;
const DEFAULT_MAX_CALLS_PER_MINUTE = 60;
const RATE_LIMIT_REASONS = new Set(["RATE_LIMITED", "HTTP_429"]);
// `baseline` and the first `poll` run seconds apart and read the same light
// methods; a short-lived local cache lets the poll reuse them. Regular checks
// are minutes apart and never hit it. Quotes are never cached.
const CACHE_TTL_MS = 180_000;
const CACHEABLE_METHODS = new Set([
  "assets profile",
  "market flow",
  "kol stances",
  "filings list",
  "smart insiders",
  "calendar macro",
]);
// Filings, Form 4 insiders, 13F holders, financials, and the value chain only
// exist for operating companies; crypto, commodities, and funds skip them.
const hasCorporateData = (assetClass) => assetClass === "equity";

export class CliError extends Error {
  constructor(message, exitCode = 1, reason = "PORTFOLIO_WATCH_ERROR") {
    super(message);
    this.exitCode = exitCode;
    this.reason = reason;
  }
}

export function homeDir(env = process.env) {
  return env.CUEBOOK_PORTFOLIO_WATCH_HOME
    ? path.resolve(env.CUEBOOK_PORTFOLIO_WATCH_HOME)
    : path.join(os.homedir(), ".cuebook-portfolio-watch");
}

const statePath = (env) => path.join(homeDir(env), "state.json");
const pendingPath = (env) => path.join(homeDir(env), "pending.json");
const cachePath = (env) => path.join(homeDir(env), "cache.json");

function writeJsonAtomic(file, payload) {
  mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.tmp-${process.pid}`;
  writeFileSync(tmp, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  renameSync(tmp, file);
}

export function loadState(env = process.env) {
  const file = statePath(env);
  if (!existsSync(file)) {
    throw new CliError(
      "No holdings are configured yet. Run `init --holdings ...` first.",
      1,
      "NOT_INITIALIZED",
    );
  }
  const state = JSON.parse(readFileSync(file, "utf-8"));
  if (state.schema !== STATE_SCHEMA) {
    throw new CliError(`Unsupported state schema in ${file}.`, 1, "STATE_SCHEMA");
  }
  return state;
}

// --- argument helpers -------------------------------------------------------

export function parseArgs(argv) {
  const [command, ...rest] = argv;
  const flags = {};
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (!token.startsWith("--")) {
      throw new CliError(`Unexpected argument: ${token}`, 1, "USAGE");
    }
    const name = token.slice(2);
    const next = rest[i + 1];
    if (next === undefined || next.startsWith("--")) flags[name] = true;
    else {
      flags[name] = next;
      i += 1;
    }
  }
  return { command, flags };
}

// "NVDA:10@120.5,TSLA:5,BTC" -> [{ symbol, quantity, costBasis }]
export function parseHoldings(spec) {
  if (typeof spec !== "string" || !spec.trim()) {
    throw new CliError("--holdings needs at least one symbol.", 1, "USAGE");
  }
  const seen = new Set();
  return spec.split(",").map((raw) => {
    const match = /^([A-Za-z0-9._-]{1,15})(?::([0-9]*\.?[0-9]+))?(?:@([0-9]*\.?[0-9]+))?$/u.exec(raw.trim());
    if (!match) {
      throw new CliError(
        `Cannot read holding "${raw.trim()}". Use SYMBOL, SYMBOL:QTY, or SYMBOL:QTY@COST.`,
        1,
        "USAGE",
      );
    }
    const symbol = match[1].toUpperCase();
    if (seen.has(symbol)) throw new CliError(`Duplicate holding ${symbol}.`, 1, "USAGE");
    seen.add(symbol);
    return {
      symbol,
      quantity: match[2] === undefined ? null : Number(match[2]),
      costBasis: match[3] === undefined ? null : Number(match[3]),
    };
  });
}

// "30m" | "4h" | "1d" | "daily" | "hourly" -> minutes
export function parseInterval(raw) {
  const text = String(raw ?? "").trim().toLowerCase();
  if (text === "daily") return 1440;
  if (text === "hourly") return 60;
  const match = /^(\d+)\s*(m|h|d)$/u.exec(text);
  if (!match) {
    throw new CliError("--interval must look like 30m, 4h, 1d, hourly, or daily.", 1, "USAGE");
  }
  const minutes = Number(match[1]) * { m: 1, h: 60, d: 1440 }[match[2]];
  if (minutes < 15) throw new CliError("--interval must be at least 15m.", 1, "USAGE");
  return minutes;
}

// --- cbk bridge -------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => {
  setTimeout(resolve, ms);
});

const positiveInt = (raw, fallback) => {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

// At most `concurrency` tasks at once and at most `perWindow` starts in any
// `windowMs` window.
export function makeLimiter(concurrency, perWindow, windowMs = 60_000) {
  let active = 0;
  let timer = null;
  const queue = [];
  const starts = [];
  const pump = () => {
    while (active < concurrency && queue.length) {
      const now = Date.now();
      while (starts.length && now - starts[0] >= windowMs) starts.shift();
      if (starts.length >= perWindow) {
        if (!timer) {
          timer = setTimeout(() => {
            timer = null;
            pump();
          }, windowMs - (now - starts[0]) + 5);
        }
        return;
      }
      starts.push(now);
      active += 1;
      const { task, resolve, reject } = queue.shift();
      Promise.resolve()
        .then(task)
        .then(resolve, reject)
        .finally(() => {
          active -= 1;
          pump();
        });
    }
  };
  return (task) => new Promise((resolve, reject) => {
    queue.push({ task, resolve, reject });
    pump();
  });
}

function runCbkProcess(bin, args, env) {
  return new Promise((resolve) => {
    execFile(bin, args, { env, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 }, (error, stdout) => {
      if (error && typeof error.code !== "number") resolve({ spawnError: error, stdout: "" });
      else resolve({ status: error ? error.code : 0, stdout: stdout ?? "" });
    });
  });
}

// Short-lived local cache of light read responses (see CACHE_TTL_MS).
export function makeResponseCache(env = process.env, nowMs = Date.now()) {
  let entries = {};
  try {
    entries = JSON.parse(readFileSync(cachePath(env), "utf-8")).entries ?? {};
  } catch {
    entries = {};
  }
  for (const [key, entry] of Object.entries(entries)) {
    if (!(nowMs - (entry?.at ?? 0) < CACHE_TTL_MS)) delete entries[key];
  }
  let dirty = false;
  return {
    get: (key) => entries[key]?.payload,
    set: (key, payload) => {
      entries[key] = { at: nowMs, payload };
      dirty = true;
    },
    flush: () => {
      if (dirty) writeJsonAtomic(cachePath(env), { entries });
    },
  };
}

// Async bridge to `cbk`: bounded concurrency, a per-minute ceiling, identical
// calls shared within one run, one retry after a rate-limit answer.
export function makeCbk(env = process.env, server = null, options = {}) {
  const bin = env.CBK_BIN || "cbk";
  const childEnv = { ...env, PATH: `${path.join(os.homedir(), ".local", "bin")}${path.delimiter}${env.PATH ?? ""}` };
  const limit = makeLimiter(
    options.concurrency ?? positiveInt(env.CUEBOOK_PORTFOLIO_WATCH_CONCURRENCY, DEFAULT_CONCURRENCY),
    options.perMinute ?? positiveInt(env.CUEBOOK_PORTFOLIO_WATCH_MAX_CALLS_PER_MINUTE, DEFAULT_MAX_CALLS_PER_MINUTE),
  );
  const cache = options.cache ?? null;
  const memo = new Map();
  const stats = { calls: 0, cached: 0, shared: 0, retries: 0 };

  const invoke = async (args) => {
    const fullArgs = [...args, "--json", ...(server ? ["--server", server] : [])];
    for (let attempt = 1; ; attempt += 1) {
      const run = await limit(() => {
        stats.calls += 1;
        return runCbkProcess(bin, fullArgs, childEnv);
      });
      if (run.spawnError) {
        const missing = ["ENOENT", "EACCES"].includes(run.spawnError.code);
        throw new CliError(
          missing
            ? "Cuebook CLI (cbk) is not runnable. Follow the Skill readiness gate before polling."
            : `cbk ${args.slice(0, 2).join(" ")} could not run (${run.spawnError.code ?? "spawn error"}).`,
          missing ? 2 : 1,
          missing ? "CBK_NOT_FOUND" : "CBK_CALL_FAILED",
        );
      }
      let payload = null;
      try {
        payload = JSON.parse(run.stdout);
      } catch {
        payload = null;
      }
      if (run.status === 0 && payload?.ok !== false) return payload ?? {};
      const reason = payload?.error?.reason ?? payload?.error?.code ?? payload?.reason ?? "CBK_CALL_FAILED";
      if (attempt === 1 && RATE_LIMIT_REASONS.has(reason)) {
        stats.retries += 1;
        await sleep(Math.min(Math.max(Number(payload?.error?.retryAfterSeconds) || 5, 1), 15) * 1000);
        continue;
      }
      const error = new CliError(`cbk ${args.slice(0, 2).join(" ")} failed (${reason}).`, run.status === 2 ? 2 : 1, reason);
      error.cbkExit = run.status;
      throw error;
    }
  };

  const cbk = (args) => {
    const key = [server ?? "", ...args].join("\u0000");
    if (memo.has(key)) {
      stats.shared += 1;
      return memo.get(key);
    }
    const cacheable = cache && CACHEABLE_METHODS.has(args.slice(0, 2).join(" "));
    const hit = cacheable ? cache.get(key) : undefined;
    let pending;
    if (hit !== undefined) {
      stats.cached += 1;
      pending = Promise.resolve(hit);
    } else {
      pending = invoke(args).then((payload) => {
        if (cacheable) cache.set(key, payload);
        return payload;
      });
    }
    memo.set(key, pending);
    return pending;
  };
  cbk.stats = stats;
  return cbk;
}

const chunk = (items, size) => {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

const toMs = (value) => {
  const ms = Date.parse(value ?? "");
  return Number.isFinite(ms) ? ms : null;
};
const num = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const round = (value, digits = 2) => (value === null ? null : Number(value.toFixed(digits)));
const clip = (text, max) => {
  const flat = String(text ?? "").replace(/\s+/gu, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}\u2026` : flat;
};
const pct = (part, whole) => (part !== null && whole ? round(((part - whole) / Math.abs(whole)) * 100, 1) : null);

async function fetchQuotes(cbk, symbols) {
  const bySymbol = new Map();
  const payloads = await Promise.all(chunk(symbols, 20).map((group) => cbk(["market", "quote", ...group])));
  for (const payload of payloads) {
    for (const item of payload?.data?.items ?? []) {
      if (item?.symbol) bySymbol.set(String(item.symbol).toUpperCase(), item);
    }
  }
  return bySymbol;
}

// --- candidate extraction ---------------------------------------------------

export function briefCandidates(symbol, brief) {
  const out = [];
  for (const kind of ["progress", "bullish", "bearish"]) {
    for (const note of brief?.[kind] ?? []) {
      if (!note?.id) continue;
      out.push({
        key: `brief:${note.id}`,
        source: "asset_brief",
        kind: `brief_${kind}`,
        tier: "digest",
        symbol,
        at: note.lastReinforcedAt ?? brief.updatedAt ?? null,
        text: note.text ?? "",
        sourceCount: note.sourceCount ?? null,
      });
    }
  }
  return out;
}

export function filingCandidates(symbol, items) {
  return (items ?? []).filter((item) => item?.id).map((item) => ({
    key: `filing:${item.id}`,
    source: "filings_list",
    kind: "filing",
    tier: "official",
    symbol,
    at: item.publishedAt ?? null,
    text: clip(item.title, 200),
    detail: clip(item.summary, 320),
    category: item.kind ?? null,
    formType: item.formType ?? null,
    origin: item.sourceType ?? null,
  }));
}

export function insiderCandidates(symbol, items) {
  return (items ?? []).filter((item) => item?.id && item.planned !== true).map((item) => ({
    key: `form4:${item.id}`,
    source: "smart_insiders",
    kind: "insider_trade",
    tier: "official",
    symbol,
    at: item.filedAt ?? null,
    text: `${item.personName ?? "Insider"} ${item.side ?? "traded"}`,
    side: item.side ?? null,
    valueUsd: num(item.valueUsd),
    shares: num(item.shares),
    tradeDate: item.tradeDate ?? null,
  }));
}

export function macroCandidates(items, nowMs) {
  const out = [];
  for (const item of items ?? []) {
    if (!item?.releaseKey) continue;
    const at = toMs(item.scheduledAt);
    const base = {
      source: "calendar_macro",
      tier: "official",
      symbol: null,
      at: item.scheduledAt ?? null,
      text: item.title ?? "",
      economy: item.economy ?? null,
      actual: item.actual ?? null,
      forecast: item.forecast ?? null,
      previous: item.previous ?? null,
      expectationOutcome: item.expectationOutcome ?? null,
    };
    if (item.status === "reported") {
      out.push({ ...base, key: `macro:${item.releaseKey}:reported`, kind: "macro_reported" });
    } else if (at !== null && at >= nowMs && at - nowMs <= UPCOMING_HORIZON_HOURS * HOUR_MS) {
      out.push({ ...base, key: `macro:${item.releaseKey}:upcoming`, kind: "macro_upcoming", upcoming: true });
    }
  }
  return out;
}

export function upcomingCandidates(items, heldSymbols, nowMs) {
  const out = [];
  for (const item of items ?? []) {
    const symbol = String(item?.symbol ?? item?.ticker ?? "").toUpperCase();
    if (!heldSymbols.has(symbol)) continue;
    // Most corporate events carry only a date. Read a bare date as midday UTC
    // so it is not treated as already past during the US pre-market.
    const dateOnly = item.scheduledDate ?? item.date ?? null;
    const when = item.scheduledAt ?? item.startsAt ?? item.eventAt
      ?? (dateOnly ? `${String(dateOnly).slice(0, 10)}T12:00:00Z` : null);
    const at = toMs(when);
    if (at === null || at < nowMs - DAY_MS) continue;
    const label = item.title ?? item.eventType ?? item.kind ?? "event";
    const id = item.id ?? item.eventKey ?? `${symbol}:${label}:${String(when).slice(0, 10)}`;
    const soon = at - nowMs <= UPCOMING_HORIZON_HOURS * HOUR_MS;
    out.push({
      key: `event:${id}:${soon ? "day-before" : "week-ahead"}`,
      source: "calendar_upcoming",
      kind: "corporate_event_upcoming",
      tier: "official",
      symbol,
      at: when,
      text: clip(item.title ?? item.eventType ?? item.kind ?? "Scheduled corporate event", 160),
      eventType: item.eventType ?? null,
      upcoming: true,
    });
  }
  return out;
}

export function narrativeCandidates(narratives, symbolsByAssetId) {
  const out = [];
  for (const narrative of narratives ?? []) {
    const linked = (narrative?.assetIds ?? [])
      .map((assetId) => symbolsByAssetId.get(Number(assetId)))
      .filter(Boolean);
    if (!linked.length) continue;
    for (const event of narrative.events ?? []) {
      if (!event?.id) continue;
      out.push({
        key: `narrative:${event.id}`,
        source: "scout_hot",
        kind: "narrative_event",
        tier: "digest",
        symbol: null,
        linkedHoldings: [...new Set(linked)],
        at: event.occurredAt ?? null,
        text: clip(event.title, 160),
        detail: clip(event.summary, 320),
        direction: event.direction ?? null,
        narrative: narrative.title ?? null,
      });
    }
  }
  return out;
}

export function positionSnapshot(holding, quoteItem, thresholds, lastPrice) {
  const quote = quoteItem?.quote ?? {};
  const price = num(quote.price);
  const prevClose = num(quote.prevClose);
  const dayChangePct = num(quote.changePct);
  const assetClass = quoteItem?.assetClass ?? holding.assetClass ?? "equity";
  const threshold = holding.moveThresholdPct
    ?? thresholds?.[assetClass] ?? thresholds?.equity ?? DEFAULT_MOVE_THRESHOLD_PCT.equity;
  const sinceLastCheckPct = price !== null && lastPrice ? ((price - lastPrice) / lastPrice) * 100 : null;
  const hasQty = holding.quantity !== null && holding.quantity !== undefined;
  return {
    symbol: holding.symbol,
    displayName: quoteItem?.displayName ?? holding.displayName ?? null,
    assetClass,
    quantity: holding.quantity ?? null,
    costBasis: holding.costBasis ?? null,
    price,
    currency: quote.currency ?? null,
    priceObservedAt: quote.observedAt ?? null,
    session: quote.displayState ?? quote.session?.state ?? quote.session?.kind ?? null,
    dayChangePct: round(dayChangePct),
    sinceLastCheckPct: round(sinceLastCheckPct),
    positionValue: hasQty && price !== null ? round(holding.quantity * price) : null,
    dayPnl: hasQty && price !== null && prevClose !== null ? round(holding.quantity * (price - prevClose)) : null,
    unrealizedPnlPct: holding.costBasis && price !== null
      ? round(((price - holding.costBasis) / holding.costBasis) * 100)
      : null,
    moveThresholdPct: threshold,
  };
}

export function moveCandidates(snapshot, quoteItem, tickId) {
  const out = [];
  const threshold = snapshot.moveThresholdPct;
  const dayKey = String(quoteItem?.quote?.dailyCloses?.latest?.closeAt ?? snapshot.priceObservedAt ?? "").slice(0, 10);
  if (snapshot.dayChangePct !== null && Math.abs(snapshot.dayChangePct) >= threshold) {
    const bucket = Math.trunc(snapshot.dayChangePct / threshold);
    out.push({
      key: `move:${snapshot.symbol}:${dayKey}:${bucket}`,
      source: "market_quote",
      kind: "price_move",
      tier: "market",
      symbol: snapshot.symbol,
      at: snapshot.priceObservedAt,
      text: `${snapshot.symbol} is ${snapshot.dayChangePct > 0 ? "up" : "down"} ${Math.abs(snapshot.dayChangePct)}% versus the previous close`,
      dayChangePct: snapshot.dayChangePct,
      sinceLastCheckPct: snapshot.sinceLastCheckPct,
      alwaysFresh: true,
    });
  } else if (snapshot.sinceLastCheckPct !== null && Math.abs(snapshot.sinceLastCheckPct) >= threshold) {
    out.push({
      key: `move:${snapshot.symbol}:since:${tickId}`,
      source: "market_quote",
      kind: "price_move",
      tier: "market",
      symbol: snapshot.symbol,
      at: snapshot.priceObservedAt,
      text: `${snapshot.symbol} moved ${snapshot.sinceLastCheckPct}% since the last check`,
      dayChangePct: snapshot.dayChangePct,
      sinceLastCheckPct: snapshot.sinceLastCheckPct,
      alwaysFresh: true,
    });
  }
  return out;
}

// Event cards from the Cue stream (media, news, and synthesized events). Single
// commentator posts (`kol_view`) are dropped: they are opinion, not events.
export function eventCardCandidates(symbol, items) {
  return (items ?? []).filter((item) => item?.id && item.cardKind !== "kol_view").map((item) => ({
    key: `card:${item.id}`,
    source: "scout_cues",
    kind: "event_card",
    tier: "media",
    symbol,
    at: item.occurredAt ?? null,
    text: clip(item.title || item.summary, 200),
    detail: item.title ? clip(item.summary, 320) : "",
    cardKind: item.cardKind ?? null,
    alsoMentions: (item.symbols ?? []).filter((other) => other !== symbol).slice(0, 5),
  }));
}

// Price crossing a level recorded at baseline time (support, resistance,
// long moving average, or the user's own cost). A price exactly on a level
// counts as above it, so stopping on the level is never a blind spot.
export function levelCandidates(symbol, levels, previousPrice, price, dayKey) {
  if (previousPrice === null || previousPrice === undefined || price === null) return [];
  const out = [];
  for (const level of levels ?? []) {
    const value = num(level?.price);
    if (value === null) continue;
    const before = previousPrice >= value ? "above" : "below";
    const direction = price >= value ? "above" : "below";
    if (before === direction) continue;
    out.push({
      key: `level:${symbol}:${level.name}:${direction}:${dayKey}`,
      source: "market_quote",
      kind: "level_cross",
      tier: "market",
      urgent: true,
      symbol,
      at: null,
      text: `${symbol} moved ${direction} ${level.name} (${round(value)})`,
      level: level.name,
      levelPrice: round(value),
      direction,
      alwaysFresh: true,
    });
  }
  return out;
}

const bullShare = (counts) => {
  const total = (counts?.bull ?? 0) + (counts?.bear ?? 0);
  return total >= SENTIMENT_MIN_SAMPLE ? ((counts.bull ?? 0) / total) * 100 : null;
};

// Aggregate commentator positioning only: counts, never individual posts.
export function sentimentCandidates(symbol, reference, current, dayKey) {
  const before = bullShare(reference);
  const after = bullShare(current);
  if (before === null || after === null || Math.abs(after - before) < SENTIMENT_SHIFT_POINTS) return [];
  return [{
    key: `sentiment:${symbol}:${dayKey}:${after > before ? "up" : "down"}`,
    source: "kol_stances",
    kind: "sentiment_shift",
    tier: "market",
    symbol,
    at: null,
    text: `Share of tracked commentators positioned bullish on ${symbol} went from ${round(before, 0)}% to ${round(after, 0)}%`,
    bullishShareBefore: round(before, 0),
    bullishShareNow: round(after, 0),
    alwaysFresh: true,
    updatesReference: "sentiment",
  }];
}

export function flowCandidates(symbol, reference, current, dayKey) {
  const out = [];
  const flip = (name, before, after, pivot, label) => {
    if (before === null || before === undefined || after === null || after === undefined) return;
    if (Math.sign(before - pivot) === Math.sign(after - pivot) || after === pivot) return;
    out.push({
      key: `flow:${symbol}:${name}:${after > pivot ? "above" : "below"}:${dayKey}`,
      source: "market_flow",
      kind: "flow_shift",
      tier: "market",
      symbol,
      at: null,
      text: `${symbol} ${label} flipped from ${round(before)} to ${round(after)}`,
      alwaysFresh: true,
      updatesReference: "flow",
    });
  };
  flip("funding", reference?.fundingAnnualPct, current?.fundingAnnualPct, 0, "annualized perp funding");
  flip("putcall", reference?.putCallOiRatio, current?.putCallOiRatio, 1, "put/call open-interest ratio");
  return out;
}

const readFlow = (payload) => ({
  fundingAnnualPct: round(num(payload?.data?.fundingAnnualPct)),
  netActiveFlow24hUsd: round(num(payload?.data?.netActiveFlow24hUsd), 0),
  putCallOiRatio: round(num(payload?.data?.putCallOiRatio)),
});
const readSentiment = (payload) => ({
  bull: num(payload?.data?.bullishCount) ?? 0,
  bear: num(payload?.data?.bearishCount) ?? 0,
});

// Reduce the ~70 KB technicals payload to the handful of numbers a holder needs.
export function compactStructure(structure) {
  if (!structure) return null;
  const closes = (structure.closeHistory ?? []).map((bar) => num(bar?.close)).filter((value) => value !== null);
  const high = closes.length ? Math.max(...closes) : null;
  const low = closes.length ? Math.min(...closes) : null;
  const lastClose = num(structure.lastClose);
  const zone = (item) => ({ label: item.label, low: round(num(item.low)), high: round(num(item.high)), touches: item.touches ?? null });
  return {
    asOfDay: structure.asOfDay ?? null,
    trend: structure.trend ?? null,
    lastClose,
    sma20: round(num(structure.sma20)),
    sma50: round(num(structure.sma50)),
    sma200: round(num(structure.sma200)),
    rsi14: round(num(structure.rsi14), 1),
    atrPct: round(num(structure.atrPct), 1),
    relativeVolume20: round(num(structure.relativeVolume20), 2),
    macdState: structure.macd?.state ?? null,
    supports: (structure.supports ?? []).slice(0, 2).map(zone),
    resistances: (structure.resistances ?? []).slice(0, 2).map(zone),
    oneYearHigh: round(high),
    oneYearLow: round(low),
    pctBelowOneYearHigh: high && lastClose !== null ? round(((high - lastClose) / high) * 100, 1) : null,
  };
}

export function referenceLevels(structure, costBasis) {
  const levels = [];
  // Support breaks when price falls under the bottom of its zone; resistance
  // breaks when price clears the top of its zone.
  for (const zone of structure?.supports ?? []) levels.push({ name: `support ${zone.label}`, price: zone.low });
  for (const zone of structure?.resistances ?? []) levels.push({ name: `resistance ${zone.label}`, price: zone.high });
  if (structure?.sma200) levels.push({ name: "200-day average", price: structure.sma200 });
  if (structure?.oneYearLow) levels.push({ name: "one-year low", price: structure.oneYearLow });
  if (costBasis) levels.push({ name: "your cost", price: costBasis });
  return levels.filter((level) => num(level.price) !== null);
}

export function compactFinancials(data) {
  if (!data) return null;
  const quarters = data.quarterly ?? [];
  const latest = quarters[0] ?? null;
  const yearAgo = quarters[4] ?? null;
  const earnings = data.recentEarnings ?? [];
  const reported = earnings.find((entry) => entry.status === "reported") ?? null;
  const next = earnings.find((entry) => entry.status !== "reported") ?? null;
  if (!latest && !reported && !data.valuation?.marketCapUsd) return null;
  return {
    latestQuarter: latest && {
      period: latest.periodKey,
      revenue: latest.revenues ?? null,
      revenueYoYPct: yearAgo ? pct(num(latest.revenues), num(yearAgo.revenues)) : null,
      grossMarginPct: latest.grossMarginPct ?? null,
      operatingMarginPct: latest.operatingMarginPct ?? null,
      netIncome: latest.netIncome ?? null,
      cash: latest.cashAndEquivalents ?? null,
    },
    ttmRevenue: data.ttm?.revenues ?? null,
    marketCapUsd: data.valuation?.marketCapUsd ?? null,
    trailingPe: round(num(data.valuation?.trailingPe), 1),
    lastEarnings: reported && {
      period: `${reported.fiscalYear ?? ""} ${reported.fiscalPeriod ?? ""}`.trim(),
      date: reported.scheduledDate ?? null,
      epsActual: reported.actualEps ?? null,
      epsEstimate: reported.estimatedEps ?? null,
      revenueVsEstimatePct: pct(num(reported.actualRevenue), num(reported.estimatedRevenue)),
    },
    nextEarningsDate: next?.scheduledDate ?? null,
  };
}

export function compactInsiders(items, nowMs) {
  const recent = (items ?? []).filter((item) => {
    const at = toMs(item.filedAt);
    return item.planned !== true && at !== null && nowMs - at <= 90 * DAY_MS;
  });
  const sum = (side) => recent.filter((item) => item.side === side);
  const total = (list) => round(list.reduce((acc, item) => acc + (num(item.valueUsd) ?? 0), 0), 0);
  return {
    windowDays: 90,
    buys: { count: sum("buy").length, valueUsd: total(sum("buy")) },
    sells: { count: sum("sell").length, valueUsd: total(sum("sell")) },
    latestFiledAt: recent.map((item) => item.filedAt).sort().at(-1) ?? null,
  };
}

// One compact, multi-source picture of a holding for the cold start.
export async function buildDossier(holding, quoteItem, cbk, safe, nowMs, thresholds) {
  const symbol = holding.symbol;
  const corporate = hasCorporateData(quoteItem?.assetClass ?? holding.assetClass);
  const skip = null;
  // Every source for this holding is requested at once; the limiter in
  // makeCbk decides how many actually run in parallel.
  const [
    profilePayload,
    technicalsPayload,
    flowPayload,
    stancePayload,
    financialsPayload,
    holdersPayload,
    insidersPayload,
    filingsPayload,
    chainPayload,
  ] = await Promise.all([
    safe(`assets profile ${symbol}`, ["assets", "profile", symbol]),
    safe(`market technicals ${symbol}`, ["market", "technicals", symbol]),
    safe(`market flow ${symbol}`, ["market", "flow", symbol]),
    safe(`kol stances ${symbol}`, ["kol", "stances", symbol, "--limit", "1"]),
    corporate ? safe(`assets financials ${symbol}`, ["assets", "financials", symbol, "--limit", "5"]) : skip,
    corporate ? safe(`smart holders ${symbol}`, ["smart", "holders", symbol, "--limit", "5"]) : skip,
    corporate ? safe(`smart insiders ${symbol}`, ["smart", "insiders", symbol, "--non-plan-only", "--limit", "30"]) : skip,
    corporate ? safe(`filings list ${symbol}`, ["filings", "list", symbol, "--limit", "10"]) : skip,
    corporate ? safe(`assets chain ${symbol}`, ["assets", "chain", symbol, "--limit", "8"]) : skip,
  ]);
  const profile = profilePayload?.data ?? null;
  const business = profile?.businessProfile ?? null;
  const structure = compactStructure(technicalsPayload?.data?.structure ?? null);
  const flow = readFlow(flowPayload);
  const sentiment = readSentiment(stancePayload);
  const dossier = {
    symbol,
    name: quoteItem?.displayName ?? holding.displayName ?? null,
    assetClass: quoteItem?.assetClass ?? holding.assetClass ?? null,
    sector: profile?.sector ?? null,
    industry: profile?.industry ?? null,
    business: business && {
      oneLiner: clip(business.oneLinerEn, 260),
      segments: (business.revenueSegments ?? []).slice(0, 4).map((seg) => ({ name: clip(seg.name, 60), sharePct: seg.sharePct ?? null })),
      drivers: (business.keyDrivers ?? []).slice(0, 4).map((line) => clip(line, 150)),
      vulnerabilities: (business.keyVulnerabilities ?? []).slice(0, 4).map((line) => clip(line, 150)),
      geography: (business.geoExposure ?? []).slice(0, 4).map((geo) => ({ region: geo.region, kind: geo.kind, sharePct: geo.sharePct ?? null })),
      themes: (business.themes ?? []).filter((theme) => ["pure", "meaningful"].includes(theme.purity)).slice(0, 4)
        .map((theme) => ({ theme: theme.themeSlug, purity: theme.purity })),
    },
    financials: null,
    priceStructure: structure,
    flow,
    commentatorPositioning: { bullish: sentiment.bull, bearish: sentiment.bear },
    ownership: null,
    insiderActivity: null,
    recentFilings: [],
    valueChain: [],
    digestHeadline: profile?.brief?.headline ? clip(profile.brief.headline, 140) : null,
  };
  if (corporate) {
    dossier.financials = compactFinancials(financialsPayload?.data);
    const holders = holdersPayload?.data?.shareholders;
    if (holders?.institutional) {
      dossier.ownership = {
        reportQuarter: holders.institutional.latestReportQuarter ?? null,
        institutionCount: holders.institutional.totalHolderCount ?? null,
        top: (holders.institutional.items ?? []).slice(0, 3)
          .map((item) => ({ name: clip(item.displayName, 40), ownershipPct: round(num(item.ownershipPct), 2) })),
      };
    }
    dossier.insiderActivity = compactInsiders(insidersPayload?.data?.items, nowMs);
    const filings = filingsPayload?.data?.items ?? [];
    dossier.recentFilings = filings
      .filter((item) => (toMs(item.publishedAt) ?? 0) >= nowMs - 60 * DAY_MS)
      .slice(0, 6)
      .map((item) => ({ date: String(item.publishedAt ?? "").slice(0, 10), form: item.formType ?? item.sourceType ?? null, category: item.kind ?? null, title: clip(item.title, 120) }));
    const chain = chainPayload?.data?.relationships ?? [];
    const peers = new Map();
    for (const edge of chain) {
      if (edge?.peerSymbol && !peers.has(edge.peerSymbol)) peers.set(edge.peerSymbol, edge.relationKind ?? null);
    }
    dossier.valueChain = [...peers].slice(0, 6).map(([peer, relation]) => ({ symbol: peer, relation }));
  }
  const classDefault = thresholds?.[dossier.assetClass] ?? DEFAULT_MOVE_THRESHOLD_PCT.equity;
  const reference = {
    at: new Date(nowMs).toISOString(),
    levels: referenceLevels(structure, holding.costBasis),
    atrPct: structure?.atrPct ?? null,
    sentiment,
    flow,
    reportQuarter: dossier.ownership?.reportQuarter ?? null,
  };
  // A move matters when it exceeds the holding's own normal daily range.
  const moveThresholdPct = structure?.atrPct
    ? round(Math.min(Math.max(structure.atrPct, classDefault), classDefault * 2), 1)
    : classDefault;
  return { dossier, reference, moveThresholdPct };
}

// Keep a candidate when it is unseen and inside the lookback window. Scheduled
// (upcoming) items and price moves carry their own freshness and skip the floor.
export function selectFresh(candidates, seen, floorMs) {
  const picked = [];
  const taken = new Set();
  for (const candidate of candidates) {
    if (seen[candidate.key] || taken.has(candidate.key)) continue;
    if (!candidate.upcoming && !candidate.alwaysFresh) {
      const at = toMs(candidate.at);
      if (at === null || at < floorMs) continue;
    }
    taken.add(candidate.key);
    picked.push(candidate);
  }
  return picked;
}

export function lookbackFloorMs(state, nowMs) {
  const last = toMs(state.lastCheckedAt);
  if (last === null) return nowMs - FIRST_RUN_LOOKBACK_HOURS * HOUR_MS;
  return Math.max(last - OVERLAP_HOURS * HOUR_MS, nowMs - MAX_LOOKBACK_DAYS * DAY_MS);
}

// --- commands ---------------------------------------------------------------

// Which holdings `init` should end up with. `--holdings` replaces the list,
// `--add` and `--remove` edit the stored one. A symbol given without a
// quantity or cost keeps whatever was stored for it.
export function planHoldings(previousHoldings, flags) {
  const editing = flags.add !== undefined || flags.remove !== undefined;
  if (!flags.holdings && !editing) return null;
  if (editing && !previousHoldings?.length && !flags.holdings) {
    throw new CliError("Nothing to edit yet. Run `init --holdings ...` first.", 1, "NOT_INITIALIZED");
  }
  const stored = new Map((previousHoldings ?? []).map((item) => [item.symbol, item]));
  let specs = flags.holdings
    ? parseHoldings(flags.holdings)
    : (previousHoldings ?? []).map(({ symbol, quantity, costBasis }) => ({ symbol, quantity, costBasis }));
  if (typeof flags.remove === "string") {
    const drop = new Set(flags.remove.split(",").map((item) => item.trim().toUpperCase()).filter(Boolean));
    specs = specs.filter((item) => !drop.has(item.symbol));
  }
  if (typeof flags.add === "string") {
    const bySymbol = new Map(specs.map((item) => [item.symbol, item]));
    for (const item of parseHoldings(flags.add)) bySymbol.set(item.symbol, item);
    specs = [...bySymbol.values()];
  }
  if (!specs.length) throw new CliError("At least one holding is required.", 1, "USAGE");
  return specs.map((item) => ({
    symbol: item.symbol,
    quantity: item.quantity ?? stored.get(item.symbol)?.quantity ?? null,
    costBasis: item.costBasis ?? stored.get(item.symbol)?.costBasis ?? null,
  }));
}

async function cmdInit(flags, env) {
  const file = statePath(env);
  const previous = existsSync(file) ? JSON.parse(readFileSync(file, "utf-8")) : null;
  if (!flags.holdings && !previous) {
    throw new CliError("--holdings is required the first time.", 1, "USAGE");
  }
  const server = typeof flags.server === "string" ? flags.server : previous?.server ?? null;
  let holdings = previous?.holdings ?? [];
  let unresolved = [];
  const parsed = planHoldings(previous?.holdings, flags);
  if (parsed) {
    const quotes = await fetchQuotes(makeCbk(env, server), parsed.map((item) => item.symbol));
    unresolved = parsed.filter((item) => !quotes.has(item.symbol)).map((item) => item.symbol);
    if (unresolved.length) {
      throw new CliError(
        `Cuebook does not recognize: ${unresolved.join(", ")}. Resolve the exact symbol with \`cbk assets search\` and retry.`,
        1,
        "UNRESOLVED_SYMBOL",
      );
    }
    const kept = new Map((previous?.holdings ?? []).map((item) => [item.symbol, item]));
    holdings = parsed.map((item) => {
      const quoteItem = quotes.get(item.symbol);
      const before = kept.get(item.symbol) ?? {};
      return {
        ...item,
        assetId: quoteItem.assetId ?? null,
        assetClass: quoteItem.assetClass ?? null,
        displayName: quoteItem.displayName ?? null,
        lastPrice: before.lastPrice ?? null,
        reference: before.reference ?? null,
        moveThresholdPct: before.moveThresholdPct ?? null,
        card: before.card ?? null,
        told: before.told ?? [],
      };
    });
  }
  const intervalRaw = typeof flags.interval === "string" ? flags.interval : previous?.interval ?? "4h";
  const channel = typeof flags.channel === "string" ? flags.channel : previous?.channel ?? "chat";
  if (!["chat", "telegram", "host"].includes(channel)) {
    throw new CliError("--channel must be chat, telegram, or host.", 1, "USAGE");
  }
  const thresholds = { ...DEFAULT_MOVE_THRESHOLD_PCT, ...(previous?.moveThresholdPct ?? {}) };
  for (const [flag, key] of [["equity-move-pct", "equity"], ["crypto-move-pct", "crypto"]]) {
    if (flags[flag] !== undefined) {
      const value = Number(flags[flag]);
      if (!(value > 0)) throw new CliError(`--${flag} must be a positive number.`, 1, "USAGE");
      thresholds[key] = value;
    }
  }
  let heavyPerTick = previous?.heavyPerTick ?? 5;
  if (flags["heavy-per-tick"] !== undefined) {
    heavyPerTick = Number(flags["heavy-per-tick"]);
    if (!Number.isInteger(heavyPerTick) || heavyPerTick < 0 || heavyPerTick > 50) {
      throw new CliError("--heavy-per-tick must be an integer from 0 to 50.", 1, "USAGE");
    }
  }
  let heavyDailyBudget = previous?.heavyDailyBudget ?? DEFAULT_HEAVY_DAILY_BUDGET;
  if (flags["heavy-daily-budget"] !== undefined) {
    heavyDailyBudget = Number(flags["heavy-daily-budget"]);
    if (!Number.isInteger(heavyDailyBudget) || heavyDailyBudget < 0) {
      throw new CliError("--heavy-daily-budget must be a non-negative integer.", 1, "USAGE");
    }
  }
  const state = {
    schema: STATE_SCHEMA,
    createdAt: previous?.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    server,
    interval: intervalRaw,
    intervalMinutes: parseInterval(intervalRaw),
    channel,
    language: typeof flags.language === "string" ? flags.language : previous?.language ?? null,
    moveThresholdPct: thresholds,
    heavyPerTick,
    heavyDailyBudget,
    heavyUsage: previous?.heavyUsage ?? null,
    cardSweptAt: previous?.cardSweptAt ?? {},
    holdings,
    lastCheckedAt: previous?.lastCheckedAt ?? null,
    ticks: previous?.ticks ?? 0,
    seen: previous?.seen ?? {},
  };
  writeJsonAtomic(file, state);
  return publicStatus(state, env);
}

function publicStatus(state, env) {
  const last = toMs(state.lastCheckedAt);
  return {
    ok: true,
    stateFile: statePath(env),
    interval: state.interval,
    channel: state.channel,
    language: state.language,
    moveThresholdPct: state.moveThresholdPct,
    heavyPerTick: state.heavyPerTick ?? 5,
    heavyDailyBudget: state.heavyDailyBudget ?? DEFAULT_HEAVY_DAILY_BUDGET,
    heavyCallsToday: heavyUsedToday(state, new Date().toISOString().slice(0, 10)),
    holdings: state.holdings.map((holding) => ({
      symbol: holding.symbol,
      quantity: holding.quantity,
      costBasis: holding.costBasis,
      assetClass: holding.assetClass,
      displayName: holding.displayName,
      moveThresholdPct: holding.moveThresholdPct ?? null,
      baselineSavedAt: holding.card?.savedAt ?? null,
      watchpoints: holding.card?.watchpoints ?? [],
      toldCount: (holding.told ?? []).length,
    })),
    lastCheckedAt: state.lastCheckedAt,
    nextDueAt: last === null ? "now" : new Date(last + state.intervalMinutes * 60_000).toISOString(),
    ticks: state.ticks,
    seenCount: Object.keys(state.seen).length,
    pendingTick: existsSync(pendingPath(env)) ? JSON.parse(readFileSync(pendingPath(env), "utf-8")).tickId : null,
  };
}

const makeSafe = (cbk, errors) => async (label, args) => {
  try {
    return await cbk(args);
  } catch (error) {
    if (error.exitCode === 2) throw error;
    errors.push({ call: label, reason: error.reason ?? "CBK_CALL_FAILED" });
    return null;
  }
};

const URGENT_FILING_KINDS = new Set(["earn", "exec", "deal", "ma", "offer", "debt", "restr", "buyback", "holder"]);
const REBASE_FILING_KINDS = new Set(["earn", "quarter", "annual"]);

export function rebaseReasons(holding, freshItems, nowMs) {
  const reasons = [];
  if (!holding.card) return ["NO_BASELINE"];
  const savedAt = toMs(holding.card.savedAt);
  if (savedAt !== null && nowMs - savedAt > CARD_MAX_AGE_DAYS * DAY_MS) reasons.push("BASELINE_STALE");
  if ((holding.told ?? []).length >= TOLD_REBASE_AT) reasons.push("TOLD_LOG_FULL");
  if (freshItems.some((item) => item.kind === "filing" && REBASE_FILING_KINDS.has(item.category))) {
    reasons.push("NEW_FINANCIALS");
  }
  return reasons;
}

// Event cards (`scout cues`) draw on the heavy daily quota, so a check reads
// them only for holdings where something moved: a price move or level cross,
// a new filing or insider trade, or a new progress note in the asset brief.
// A holding nobody has looked at for a day gets one routine read.
const CARD_SWEEP_EVERY_MS = DAY_MS;

export function cardPriority(fresh, sweptAt, nowMs, firstRun) {
  if (fresh.some((item) => item.kind === "price_move" || item.kind === "level_cross")) return 0;
  if (fresh.some((item) => item.tier === "official")) return 1;
  if (fresh.some((item) => item.kind === "brief_progress")) return 2;
  const last = toMs(sweptAt);
  if (firstRun || last === null || nowMs - last >= CARD_SWEEP_EVERY_MS) return 3;
  return null;
}

// Light reads for one holding. The limiter in makeCbk bounds how many run at
// once across the whole portfolio.
async function gatherHolding(context, holding, quoteItem) {
  const { state, safe, tickId, now } = context;
  const symbol = holding.symbol;
  const coverage = [];
  const snapshot = positionSnapshot(holding, quoteItem, state.moveThresholdPct, holding.lastPrice);
  if (snapshot.price === null) coverage.push({ symbol, issue: "NO_QUOTE" });
  const dayKey = String(quoteItem?.quote?.dailyCloses?.latest?.closeAt ?? now.toISOString()).slice(0, 10);
  const reference = holding.reference ?? null;
  const corporate = hasCorporateData(snapshot.assetClass);

  const [filings, insiders, flowPayload, stancePayload, profile] = await Promise.all([
    corporate ? safe(`filings list ${symbol}`, ["filings", "list", symbol, "--limit", "10"]) : null,
    corporate ? safe(`smart insiders ${symbol}`, ["smart", "insiders", symbol, "--non-plan-only", "--limit", "30"]) : null,
    safe(`market flow ${symbol}`, ["market", "flow", symbol]),
    safe(`kol stances ${symbol}`, ["kol", "stances", symbol, "--limit", "1"]),
    safe(`assets profile ${symbol}`, ["assets", "profile", symbol]),
  ]);

  // 1. Market facts: today's move and levels recorded at baseline.
  const candidates = moveCandidates(snapshot, quoteItem, tickId).map((item) => ({ ...item, urgent: true }));
  const previousPrice = holding.lastPrice ?? num(quoteItem?.quote?.prevClose);
  candidates.push(...levelCandidates(symbol, reference?.levels, previousPrice, snapshot.price, dayKey));

  // 2. Official disclosures.
  if (corporate) {
    candidates.push(...filingCandidates(symbol, filings?.data?.items).map((item) => ({
      ...item,
      urgent: URGENT_FILING_KINDS.has(item.category),
    })));
    candidates.push(...insiderCandidates(symbol, insiders?.data?.items));
  }

  // 3. Positioning: derivatives flow and aggregate commentator stance counts.
  const flowNow = readFlow(flowPayload);
  const sentimentNow = readSentiment(stancePayload);
  if (reference) {
    candidates.push(...flowCandidates(symbol, reference.flow, flowNow, dayKey));
    candidates.push(...sentimentCandidates(symbol, reference.sentiment, sentimentNow, dayKey));
  }

  // 4. Rolling asset brief (a digest built largely from social and media posts).
  const brief = profile?.data?.brief ?? null;
  if (!brief) coverage.push({ symbol, issue: "NO_ASSET_BRIEF" });
  candidates.push(...briefCandidates(symbol, brief));

  return { holding, symbol, snapshot, candidates, brief, flowNow, sentimentNow, coverage };
}

function finishHolding(context, gathered, cards) {
  const { state, floorMs, firstRun, nowMs } = context;
  const { holding, symbol, snapshot, brief, flowNow, sentimentNow, coverage } = gathered;
  const candidates = [...gathered.candidates];
  if (cards.status === "read") {
    if (cards.payload) candidates.push(...eventCardCandidates(symbol, cards.payload.data?.items));
    else coverage.push({ symbol, issue: "EVENT_CARDS_UNAVAILABLE" });
  } else if (cards.status === "skipped") {
    coverage.push({ symbol, issue: cards.reason });
  }

  const fresh = selectFresh(candidates, state.seen, floorMs);
  if (!firstRun && brief) {
    for (const kind of ["progress", "bullish", "bearish"]) {
      const shown = (brief[kind] ?? []).length;
      const newOfKind = fresh.filter((item) => item.kind === `brief_${kind}`).length;
      if (shown >= BRIEF_NOTE_LIMIT_PER_KIND && newOfKind >= shown) {
        coverage.push({ symbol, issue: "BRIEF_WINDOW_SATURATED", kind });
      }
    }
  }
  const updates = {};
  if (fresh.some((item) => item.updatesReference === "sentiment")) updates.sentiment = sentimentNow;
  if (fresh.some((item) => item.updatesReference === "flow")) updates.flow = flowNow;

  return {
    symbol,
    price: snapshot.price,
    coverage,
    referenceUpdates: Object.keys(updates).length ? updates : null,
    ledgerKeys: fresh.map((item) => item.key),
    out: {
      ...snapshot,
      baseline: holding.card
        ? {
          savedAt: holding.card.savedAt,
          state: holding.card.state,
          watchpoints: holding.card.watchpoints,
          thesis: holding.card.thesis ?? null,
          keyDates: holding.card.keyDates ?? [],
          related: holding.card.related ?? [],
        }
        : null,
      alreadyTold: (holding.told ?? []).slice(-TOLD_REBASE_AT),
      rebaseDue: rebaseReasons(holding, fresh, nowMs),
      flow: flowNow,
      commentatorPositioning: { bullish: sentimentNow.bull, bearish: sentimentNow.bear },
      urgentCount: fresh.filter((item) => item.urgent).length,
      // Everything fresh enters the ledger, but only a couple of bullish and
      // bearish digest notes are shown so structured sources stay in front.
      items: ["brief_bullish", "brief_bearish"].reduce(
        (shown, kind) => {
          let kept = 0;
          return shown.filter((item) => item.kind !== kind || (kept += 1) <= DIGEST_OPINION_NOTES_SHOWN);
        },
        fresh.map(({ alwaysFresh, updatesReference, ...item }) => item),
      ),
    },
  };
}

export async function runPoll(state, cbk, now = new Date()) {
  const nowMs = now.getTime();
  const tickId = `t${now.toISOString().replace(/[-:.]/gu, "").slice(0, 15)}`;
  const floorMs = lookbackFloorMs(state, nowMs);
  const firstRun = !state.lastCheckedAt;
  const errors = [];
  const safe = makeSafe(cbk, errors);

  const symbols = state.holdings.map((holding) => holding.symbol);
  const quotes = await fetchQuotes(cbk, symbols);
  const symbolsByAssetId = new Map();
  for (const holding of state.holdings) {
    const quoteItem = quotes.get(holding.symbol);
    if (quoteItem?.assetId !== undefined) symbolsByAssetId.set(Number(quoteItem.assetId), holding.symbol);
    else if (holding.assetId) symbolsByAssetId.set(Number(holding.assetId), holding.symbol);
  }
  const context = { state, safe, tickId, floorMs, firstRun, nowMs, now };

  const heldSet = new Set(symbols);
  const [gathered, macro, upcoming, hot] = await Promise.all([
    Promise.all(state.holdings.map((holding) => gatherHolding(context, holding, quotes.get(holding.symbol) ?? null))),
    safe("calendar macro", ["calendar", "macro", "--days", "7", "--limit", "50"]),
    safe(
      "calendar upcoming",
      ["calendar", "upcoming", "--tickers", symbols.join(","), "--days", String(EARNINGS_HORIZON_DAYS), "--limit", "50"],
    ),
    safe("scout hot", ["scout", "hot", "--limit", "30"]),
  ]);

  // Event cards: only where something moved, most urgent first, inside the
  // per-check and daily heavy-call ceilings.
  const usageDay = now.toISOString().slice(0, 10);
  const heavyLeftToday = Math.max(0, (state.heavyDailyBudget ?? DEFAULT_HEAVY_DAILY_BUDGET) - heavyUsedToday(state, usageDay));
  const heavyBudget = Math.max(0, Math.min(state.heavyPerTick ?? 5, heavyLeftToday));
  const wanted = gathered
    .map((entry, index) => ({
      index,
      priority: cardPriority(selectFresh(entry.candidates, state.seen, floorMs), state.cardSweptAt?.[entry.symbol], nowMs, firstRun),
    }))
    .filter((entry) => entry.priority !== null)
    .sort((a, b) => a.priority - b.priority || a.index - b.index);
  const chosen = new Set(wanted.slice(0, heavyBudget).map((entry) => entry.index));
  const cardResults = await Promise.all(gathered.map(async (entry, index) => {
    if (chosen.has(index)) {
      const payload = await safe(`scout cues ${entry.symbol}`, ["scout", "cues", "--sym", entry.symbol, "--limit", "30"]);
      return { status: "read", payload };
    }
    if (wanted.some((item) => item.index === index)) {
      return { status: "skipped", reason: heavyLeftToday === 0 ? "EVENT_CARDS_DAILY_BUDGET_SPENT" : "EVENT_CARDS_SKIPPED_THIS_TICK" };
    }
    return { status: "not_needed" };
  }));
  const cardSweptAt = {};
  for (const index of chosen) cardSweptAt[gathered[index].symbol] = now.toISOString();

  const slices = gathered.map((entry, index) => finishHolding(context, entry, cardResults[index]));
  const holdingsOut = slices.map((slice) => slice.out);
  const coverage = slices.flatMap((slice) => slice.coverage);
  const ledgerKeys = slices.flatMap((slice) => slice.ledgerKeys);
  const prices = {};
  const referenceUpdates = {};
  for (const slice of slices) {
    if (slice.price !== null) prices[slice.symbol] = slice.price;
    if (slice.referenceUpdates) referenceUpdates[slice.symbol] = slice.referenceUpdates;
  }

  const portfolioItems = selectFresh(
    [
      ...macroCandidates(macro?.data?.items, nowMs),
      ...upcomingCandidates(upcoming?.data?.items, heldSet, nowMs),
      ...narrativeCandidates(hot?.data?.items, symbolsByAssetId),
    ],
    state.seen,
    floorMs,
  );

  const keys = [...ledgerKeys, ...portfolioItems.map((item) => item.key)];
  const totalValue = holdingsOut.reduce((sum, holding) => sum + (holding.positionValue ?? 0), 0);
  for (const holding of holdingsOut) {
    holding.weightPct = totalValue > 0 && holding.positionValue !== null
      ? round((holding.positionValue / totalValue) * 100, 1)
      : null;
  }
  const count = (tier) => holdingsOut.reduce(
    (sum, holding) => sum + holding.items.filter((item) => item.tier === tier).length,
    0,
  ) + portfolioItems.filter((item) => item.tier === tier).length;
  return {
    ok: true,
    tickId,
    asOf: now.toISOString(),
    since: new Date(floorMs).toISOString(),
    firstRun,
    channel: state.channel,
    language: state.language,
    candidateCount: keys.length,
    urgentCount: holdingsOut.reduce((sum, holding) => sum + holding.urgentCount, 0),
    sourceMix: { market: count("market"), official: count("official"), media: count("media"), digest: count("digest") },
    holdings: holdingsOut,
    portfolio: { totalValue: totalValue > 0 ? round(totalValue) : null, items: portfolioItems },
    coverage,
    errors,
    heavyUsage: { day: usageDay, count: heavyUsedToday(state, usageDay) + chosen.size },
    cardSweptAt,
    pending: { tickId, asOf: now.toISOString(), keys, prices, referenceUpdates },
  };
}

// Cold start: build one compact dossier per holding from every structured source.
export async function runBaseline(state, cbk, now = new Date(), onlySymbol = null) {
  const nowMs = now.getTime();
  const errors = [];
  const safe = makeSafe(cbk, errors);
  const targets = state.holdings.filter((holding) => !onlySymbol || holding.symbol === onlySymbol);
  if (!targets.length) throw new CliError(`${onlySymbol} is not one of the holdings.`, 1, "UNKNOWN_HOLDING");
  const quotes = await fetchQuotes(cbk, state.holdings.map((holding) => holding.symbol));
  const held = new Set(state.holdings.map((holding) => holding.symbol));
  const [built, macroPayload, upcomingPayload] = await Promise.all([
    Promise.all(targets.map((holding) => buildDossier(
      holding,
      quotes.get(holding.symbol) ?? null,
      cbk,
      safe,
      nowMs,
      state.moveThresholdPct,
    ))),
    safe("calendar macro", ["calendar", "macro", "--days", "7", "--limit", "50"]),
    safe("calendar upcoming", ["calendar", "upcoming", "--tickers", [...held].join(","), "--days", "30", "--limit", "50"]),
  ]);
  const dossiers = [];
  targets.forEach((holding, index) => {
    const quoteItem = quotes.get(holding.symbol) ?? null;
    holding.reference = built[index].reference;
    holding.moveThresholdPct = built[index].moveThresholdPct;
    const position = positionSnapshot(holding, quoteItem, state.moveThresholdPct, holding.lastPrice);
    dossiers.push({ ...built[index].dossier, position, alreadyTold: holding.told ?? [], previousCard: holding.card ?? null });
  });
  const total = state.holdings.reduce((sum, holding) => {
    const price = num(quotes.get(holding.symbol)?.quote?.price);
    return sum + (holding.quantity && price !== null ? holding.quantity * price : 0);
  }, 0);
  for (const dossier of dossiers) {
    dossier.position.weightPct = total > 0 && dossier.position.positionValue !== null
      ? round((dossier.position.positionValue / total) * 100, 1)
      : null;
  }
  const themeOwners = new Map();
  for (const dossier of dossiers) {
    for (const theme of dossier.business?.themes ?? []) {
      themeOwners.set(theme.theme, [...(themeOwners.get(theme.theme) ?? []), dossier.symbol]);
    }
  }
  const macro = macroPayload?.data?.items ?? [];
  const upcoming = upcomingPayload?.data?.items ?? [];
  return {
    ok: true,
    asOf: now.toISOString(),
    holdings: dossiers,
    portfolio: {
      totalValue: total > 0 ? round(total) : null,
      sharedThemes: [...themeOwners].filter(([, owners]) => owners.length > 1).map(([theme, owners]) => ({ theme, holdings: owners })),
      holdingsLinkedByValueChain: dossiers.flatMap((dossier) => dossier.valueChain
        .filter((edge) => held.has(edge.symbol))
        .map((edge) => ({ from: dossier.symbol, to: edge.symbol, relation: edge.relation }))),
      macroAhead: macro.filter((item) => item.status !== "reported" && (toMs(item.scheduledAt) ?? 0) >= nowMs)
        .slice(0, 10)
        .map((item) => ({ at: item.scheduledAt, title: clip(item.title, 80), forecast: item.forecast ?? null, previous: item.previous ?? null })),
      corporateEventsAhead: upcoming.slice(0, 10),
    },
    errors,
  };
}

// The agent's compact state card per holding. Saving one folds the "told" log
// into the card, so memory stays a fixed size however long the watch runs.
export function applyCards(state, cards, now = new Date()) {
  const saved = [];
  for (const holding of state.holdings) {
    const card = cards?.[holding.symbol];
    if (!card) continue;
    if (typeof card.state !== "string" || !card.state.trim()) {
      throw new CliError(`Card for ${holding.symbol} needs a "state" summary.`, 1, "CARD_INVALID");
    }
    const lines = (value, max, width) => (Array.isArray(value) ? value : []).slice(0, max).map((line) => clip(line, width));
    holding.card = {
      savedAt: now.toISOString(),
      state: clip(card.state, 700),
      watchpoints: lines(card.watchpoints, 6, 200),
      thesis: card.thesis ? clip(card.thesis, 300) : holding.card?.thesis ?? null,
      keyDates: (Array.isArray(card.keyDates) ? card.keyDates : []).slice(0, 6)
        .map((entry) => ({ date: clip(entry?.date, 20), what: clip(entry?.what, 120) })),
      related: lines(card.related, 8, 15),
    };
    holding.told = [];
    saved.push(holding.symbol);
  }
  if (!saved.length) throw new CliError("No card matched a holding symbol.", 1, "CARD_INVALID");
  return saved;
}

async function cmdBaseline(flags, env) {
  const state = loadState(env);
  const only = typeof flags.symbol === "string" ? flags.symbol.toUpperCase() : null;
  const cache = makeResponseCache(env);
  const report = await runBaseline(state, makeCbk(env, state.server, { cache }), new Date(), only);
  writeJsonAtomic(statePath(env), state);
  cache.flush();
  return report;
}

function cmdRemember(flags, env) {
  if (typeof flags.file !== "string") throw new CliError("remember needs --file <cards.json>.", 1, "USAGE");
  const state = loadState(env);
  const saved = applyCards(state, JSON.parse(readFileSync(flags.file, "utf-8")));
  writeJsonAtomic(statePath(env), state);
  return { ok: true, saved };
}

async function cmdPoll(flags, env) {
  const state = loadState(env);
  const cache = makeResponseCache(env);
  const result = await runPoll(state, makeCbk(env, state.server, { cache }));
  const { pending, heavyUsage, cardSweptAt, ...report } = result;
  // Heavy calls are spent whether or not this tick is acknowledged.
  state.heavyUsage = heavyUsage;
  state.cardSweptAt = { ...(state.cardSweptAt ?? {}), ...cardSweptAt };
  writeJsonAtomic(statePath(env), state);
  writeJsonAtomic(pendingPath(env), pending);
  // The cache only carries the cold-start reads into the first check; later
  // checks, including on-demand ones seconds apart, always read fresh.
  rmSync(cachePath(env), { force: true });
  return report;
}

export function applyAck(state, pending, nowMs = Date.now(), told = {}) {
  const stamp = pending.asOf;
  for (const key of pending.keys) state.seen[key] = stamp;
  const cutoff = nowMs - SEEN_RETENTION_DAYS * DAY_MS;
  for (const [key, at] of Object.entries(state.seen)) {
    const ms = toMs(at);
    if (ms !== null && ms < cutoff) delete state.seen[key];
  }
  for (const holding of state.holdings) {
    if (pending.prices?.[holding.symbol] !== undefined) holding.lastPrice = pending.prices[holding.symbol];
    const updates = pending.referenceUpdates?.[holding.symbol];
    if (updates && holding.reference) Object.assign(holding.reference, updates);
    const line = told?.[holding.symbol];
    if (typeof line === "string" && line.trim()) {
      holding.told = [...(holding.told ?? []), { at: stamp, text: clip(line, 220) }].slice(-TOLD_LOG_LIMIT);
    }
  }
  state.lastCheckedAt = stamp;
  state.ticks = (state.ticks ?? 0) + 1;
  state.updatedAt = new Date(nowMs).toISOString();
  return state;
}

function cmdAck(flags, env) {
  const file = pendingPath(env);
  if (!existsSync(file)) throw new CliError("Nothing to acknowledge. Run `poll` first.", 1, "NO_PENDING_TICK");
  const pending = JSON.parse(readFileSync(file, "utf-8"));
  if (typeof flags.tick !== "string" || flags.tick !== pending.tickId) {
    throw new CliError(`--tick must match the latest poll (${pending.tickId}).`, 1, "TICK_MISMATCH");
  }
  const told = typeof flags["told-file"] === "string" ? JSON.parse(readFileSync(flags["told-file"], "utf-8")) : {};
  const state = applyAck(loadState(env), pending, Date.now(), told);
  writeJsonAtomic(statePath(env), state);
  rmSync(file, { force: true });
  return {
    ok: true,
    acknowledged: pending.keys.length,
    toldRecorded: Object.keys(told).filter((symbol) => state.holdings.some((holding) => holding.symbol === symbol)),
    lastCheckedAt: state.lastCheckedAt,
    ticks: state.ticks,
  };
}

function cmdReset(flags, env) {
  if (flags.all === true) {
    rmSync(statePath(env), { force: true });
    rmSync(pendingPath(env), { force: true });
    rmSync(cachePath(env), { force: true });
    return { ok: true, removed: "holdings, schedule preferences, and seen ledger" };
  }
  const state = loadState(env);
  state.seen = {};
  state.lastCheckedAt = null;
  writeJsonAtomic(statePath(env), state);
  rmSync(pendingPath(env), { force: true });
  rmSync(cachePath(env), { force: true });
  return { ok: true, removed: "seen ledger" };
}

// --- Telegram delivery (user-owned bot, credentials only from the environment)

export function readNotifyEnv(env = process.env) {
  const merged = {};
  const file = path.join(homeDir(env), "notify.env");
  if (existsSync(file)) {
    if (process.platform !== "win32" && (statSync(file).mode & 0o077) !== 0) {
      throw new CliError(
        "notify.env must be readable only by you. Run `chmod 600` on it and retry.",
        3,
        "NOTIFY_ENV_PERMISSIONS",
      );
    }
    for (const line of readFileSync(file, "utf-8").split(/\r?\n/u)) {
      const match = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*"?([^"\n]*)"?\s*$/u.exec(line);
      if (match) merged[match[1]] = match[2];
    }
  }
  for (const key of ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"]) {
    if (env[key]) merged[key] = env[key];
  }
  return merged;
}

async function cmdNotify(flags, env) {
  if (flags.channel !== "telegram") {
    throw new CliError("Only `--channel telegram` is supported by this helper.", 1, "USAGE");
  }
  const text = typeof flags["text-file"] === "string"
    ? readFileSync(flags["text-file"], "utf-8")
    : readFileSync(0, "utf-8");
  if (!text.trim()) throw new CliError("Refusing to send an empty message.", 1, "EMPTY_MESSAGE");
  const settings = readNotifyEnv(env);
  if (!settings.TELEGRAM_BOT_TOKEN || !settings.TELEGRAM_CHAT_ID) {
    throw new CliError(
      "Telegram is not connected. Deliver this alert in the chat instead and offer the setup guide.",
      3,
      "TELEGRAM_NOT_CONFIGURED",
    );
  }
  const base = env.TELEGRAM_API_BASE || "https://api.telegram.org";
  let description = "network error";
  try {
    const response = await fetch(`${base}/bot${settings.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        chat_id: settings.TELEGRAM_CHAT_ID,
        text: text.length > 4000 ? `${text.slice(0, 3990)}\n...` : text,
        disable_web_page_preview: true,
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok && body.ok) return { ok: true, channel: "telegram", delivered: true };
    description = String(body.description ?? `HTTP ${response.status}`);
  } catch {
    description = "network error";
  }
  throw new CliError(
    `Telegram delivery failed (${description.split(settings.TELEGRAM_BOT_TOKEN).join("<token>")}).`,
    3,
    "TELEGRAM_SEND_FAILED",
  );
}

const USAGE = `usage: portfolio_watch.mjs <command> [flags]
  init    --holdings NVDA:10@120,TSLA:5,BTC [--interval 4h] [--channel chat|telegram|host]
          [--add XAUUSD,ETH:2] [--remove TSLA]   (edit the stored list; quantity and cost are kept when omitted)
          [--language <tag>] [--equity-move-pct 4] [--crypto-move-pct 6] [--server <web_origin>]
          [--heavy-per-tick 5] [--heavy-daily-budget 60]
  status
  baseline [--symbol NVDA]        multi-source cold-start dossier (compact)
  remember --file <cards.json>    store the compact state card per holding
  poll
  ack     --tick <tickId> [--told-file <told.json>]
  notify  --channel telegram [--text-file <path>]   (reads the message from stdin otherwise)
  reset   [--all]`;

export async function main(argv = process.argv.slice(2), env = process.env) {
  const { command, flags } = parseArgs(argv);
  switch (command) {
    case "init": return cmdInit(flags, env);
    case "status": return publicStatus(loadState(env), env);
    case "baseline": return cmdBaseline(flags, env);
    case "remember": return cmdRemember(flags, env);
    case "poll": return cmdPoll(flags, env);
    case "ack": return cmdAck(flags, env);
    case "notify": return cmdNotify(flags, env);
    case "reset": return cmdReset(flags, env);
    default: throw new CliError(USAGE, 1, "USAGE");
  }
}

// Compare real paths: hosts often install Skills through a symlink (for
// example ~/.claude/skills -> ~/.agents/skills), and Node resolves the main
// module's symlink while process.argv[1] keeps the link path.
const realPathOf = (file) => {
  try {
    return realpathSync(file);
  } catch {
    return path.resolve(file);
  }
};
const invokedDirectly = Boolean(process.argv[1])
  && realPathOf(process.argv[1]) === realPathOf(fileURLToPath(import.meta.url));
if (invokedDirectly) {
  main().then(
    (result) => {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    },
    (error) => {
      const exitCode = error instanceof CliError ? error.exitCode : 1;
      process.stdout.write(`${JSON.stringify({
        ok: false,
        error: { reason: error.reason ?? "UNEXPECTED", message: error.message },
      }, null, 2)}\n`);
      process.exit(exitCode);
    },
  );
}

// Keep chmod available for callers that create notify.env programmatically in tests.
export const restrictFile = (file) => chmodSync(file, 0o600);
