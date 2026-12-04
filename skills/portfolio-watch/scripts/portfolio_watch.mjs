#!/usr/bin/env node
// Portfolio Watch collector and dedup ledger.
//
// Zero-dependency helper for the portfolio-watch Skill. It keeps the user's
// holdings and a "seen" ledger on the local disk, sweeps non-heavy read-only
// Cuebook OpenCLI (`cbk`) methods for every holding, and prints only the
// candidate items the user has not been shown yet. The agent decides which
// candidates matter and writes the alert; `ack` then records them as seen.
//
// The helper never reads, prints, or stores Cuebook tokens: authentication is
// owned by `cbk`. Quantities and cost basis stay in the local state file and
// are never sent to any server; only ticker symbols reach Cuebook.

import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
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
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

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

export function makeCbk(env = process.env, server = null) {
  const bin = env.CBK_BIN || "cbk";
  const childEnv = { ...env, PATH: `${path.join(os.homedir(), ".local", "bin")}${path.delimiter}${env.PATH ?? ""}` };
  return function cbk(args) {
    const fullArgs = [...args, "--json", ...(server ? ["--server", server] : [])];
    const run = spawnSync(bin, fullArgs, { env: childEnv, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 });
    if (run.error) {
      throw new CliError(
        "Cuebook CLI (cbk) is not runnable. Follow the Skill readiness gate before polling.",
        2,
        "CBK_NOT_FOUND",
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
    const error = new CliError(`cbk ${args.slice(0, 2).join(" ")} failed (${reason}).`, run.status === 2 ? 2 : 1, reason);
    error.cbkExit = run.status;
    throw error;
  };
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
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};
const round = (value, digits = 2) => (value === null ? null : Number(value.toFixed(digits)));

function fetchQuotes(cbk, symbols) {
  const bySymbol = new Map();
  for (const group of chunk(symbols, 20)) {
    const payload = cbk(["market", "quote", ...group]);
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
    symbol,
    at: item.publishedAt ?? null,
    text: item.title ?? "",
    detail: item.summary ?? "",
    category: item.kind ?? null,
    formType: item.formType ?? null,
    sourceName: item.sourceName ?? null,
    sourceUrl: item.sourceUrl ?? null,
  }));
}

export function insiderCandidates(symbol, items) {
  return (items ?? []).filter((item) => item?.id && item.planned !== true).map((item) => ({
    key: `form4:${item.id}`,
    source: "smart_insiders",
    kind: "insider_trade",
    symbol,
    at: item.filedAt ?? null,
    text: `${item.personName ?? "Insider"} ${item.side ?? "traded"}`,
    side: item.side ?? null,
    valueUsd: num(item.valueUsd),
    shares: num(item.shares),
    tradeDate: item.tradeDate ?? null,
    sourceUrl: item.sourceUrl ?? null,
  }));
}

export function reversalCandidates(symbol, items) {
  return (items ?? []).filter((item) => item?.settlementId).map((item) => ({
    key: `kolrev:${item.settlementId}`,
    source: "kol_shifts",
    kind: "kol_reversal",
    symbol,
    at: item.closedAt ?? null,
    text: `${item.displayName ?? item.handle ?? "A tracked commentator"} closed a ${item.fromDirection ?? "prior"} stance`,
    fromDirection: item.fromDirection ?? null,
    handle: item.handle ?? null,
  }));
}

export function summarizeReversals(reversals) {
  if (!reversals.length) return null;
  const closed = (direction) => reversals.filter((item) => item.fromDirection === direction).length;
  return {
    total: reversals.length,
    closedBullish: closed("bullish"),
    closedBearish: closed("bearish"),
    latestAt: reversals.map((item) => item.at).filter(Boolean).sort().at(-1) ?? null,
    sample: reversals.slice(0, 5).map((item) => item.text),
  };
}

export function macroCandidates(items, nowMs) {
  const out = [];
  for (const item of items ?? []) {
    if (!item?.releaseKey) continue;
    const at = toMs(item.scheduledAt);
    const base = {
      source: "calendar_macro",
      symbol: null,
      at: item.scheduledAt ?? null,
      text: item.title ?? "",
      economy: item.economy ?? null,
      actual: item.actual ?? null,
      forecast: item.forecast ?? null,
      previous: item.previous ?? null,
      expectationOutcome: item.expectationOutcome ?? null,
      sourceUrl: item.sourceUrl ?? null,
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
    const when = item.scheduledAt ?? item.startsAt ?? item.eventAt ?? item.date ?? item.scheduledDate ?? null;
    const at = toMs(when);
    if (at === null || at < nowMs - DAY_MS) continue;
    const id = item.id ?? item.eventKey ?? `${symbol}:${item.title ?? item.kind ?? "event"}:${String(when).slice(0, 10)}`;
    const soon = at - nowMs <= UPCOMING_HORIZON_HOURS * HOUR_MS;
    out.push({
      key: `event:${id}:${soon ? "day-before" : "week-ahead"}`,
      source: "calendar_upcoming",
      kind: "corporate_event_upcoming",
      symbol,
      at: when,
      text: item.title ?? item.kind ?? "Scheduled corporate event",
      upcoming: true,
      raw: item,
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
        symbol: null,
        linkedHoldings: [...new Set(linked)],
        at: event.occurredAt ?? null,
        text: event.title ?? "",
        detail: event.summary ?? "",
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
  const threshold = thresholds?.[assetClass] ?? thresholds?.equity ?? DEFAULT_MOVE_THRESHOLD_PCT.equity;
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

function cmdInit(flags, env) {
  const file = statePath(env);
  const previous = existsSync(file) ? JSON.parse(readFileSync(file, "utf-8")) : null;
  if (!flags.holdings && !previous) {
    throw new CliError("--holdings is required the first time.", 1, "USAGE");
  }
  const server = typeof flags.server === "string" ? flags.server : previous?.server ?? null;
  let holdings = previous?.holdings ?? [];
  let unresolved = [];
  if (flags.holdings) {
    const parsed = parseHoldings(flags.holdings);
    const quotes = fetchQuotes(makeCbk(env, server), parsed.map((item) => item.symbol));
    unresolved = parsed.filter((item) => !quotes.has(item.symbol)).map((item) => item.symbol);
    if (unresolved.length) {
      throw new CliError(
        `Cuebook does not recognize: ${unresolved.join(", ")}. Resolve the exact symbol with \`cbk assets search\` and retry.`,
        1,
        "UNRESOLVED_SYMBOL",
      );
    }
    const lastPrices = new Map((previous?.holdings ?? []).map((item) => [item.symbol, item.lastPrice ?? null]));
    holdings = parsed.map((item) => {
      const quoteItem = quotes.get(item.symbol);
      return {
        ...item,
        assetId: quoteItem.assetId ?? null,
        assetClass: quoteItem.assetClass ?? null,
        displayName: quoteItem.displayName ?? null,
        lastPrice: lastPrices.get(item.symbol) ?? null,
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
    holdings: state.holdings.map(({ symbol, quantity, costBasis, assetClass, displayName }) => ({
      symbol, quantity, costBasis, assetClass, displayName,
    })),
    lastCheckedAt: state.lastCheckedAt,
    nextDueAt: last === null ? "now" : new Date(last + state.intervalMinutes * 60_000).toISOString(),
    ticks: state.ticks,
    seenCount: Object.keys(state.seen).length,
    pendingTick: existsSync(pendingPath(env)) ? JSON.parse(readFileSync(pendingPath(env), "utf-8")).tickId : null,
  };
}

export function runPoll(state, cbk, now = new Date()) {
  const nowMs = now.getTime();
  const tickId = `t${now.toISOString().replace(/[-:.]/gu, "").slice(0, 15)}`;
  const floorMs = lookbackFloorMs(state, nowMs);
  const firstRun = !state.lastCheckedAt;
  const errors = [];
  const coverage = [];
  const safe = (label, args) => {
    try {
      return cbk(args);
    } catch (error) {
      if (error.exitCode === 2) throw error;
      errors.push({ call: label, reason: error.reason ?? "CBK_CALL_FAILED" });
      return null;
    }
  };

  const symbols = state.holdings.map((holding) => holding.symbol);
  const quotes = fetchQuotes(cbk, symbols);
  const symbolsByAssetId = new Map();
  const holdingsOut = [];
  const ledgerKeys = [];
  const prices = {};

  for (const holding of state.holdings) {
    const quoteItem = quotes.get(holding.symbol) ?? null;
    if (quoteItem?.assetId !== undefined) symbolsByAssetId.set(Number(quoteItem.assetId), holding.symbol);
    else if (holding.assetId) symbolsByAssetId.set(Number(holding.assetId), holding.symbol);
    const snapshot = positionSnapshot(holding, quoteItem, state.moveThresholdPct, holding.lastPrice);
    if (snapshot.price !== null) prices[holding.symbol] = snapshot.price;
    else coverage.push({ symbol: holding.symbol, issue: "NO_QUOTE" });

    const candidates = [...moveCandidates(snapshot, quoteItem, tickId)];
    const profile = safe(`assets profile ${holding.symbol}`, ["assets", "profile", holding.symbol]);
    const brief = profile?.data?.brief ?? null;
    if (!brief) coverage.push({ symbol: holding.symbol, issue: "NO_ASSET_BRIEF" });
    const briefItems = briefCandidates(holding.symbol, brief);
    candidates.push(...briefItems);

    if (snapshot.assetClass !== "crypto") {
      const filings = safe(`filings list ${holding.symbol}`, ["filings", "list", holding.symbol, "--limit", "10"]);
      candidates.push(...filingCandidates(holding.symbol, filings?.data?.items));
      const insiders = safe(
        `smart insiders ${holding.symbol}`,
        ["smart", "insiders", holding.symbol, "--non-plan-only", "--limit", "15"],
      );
      candidates.push(...insiderCandidates(holding.symbol, insiders?.data?.items));
    }
    const shifts = safe(`kol shifts ${holding.symbol}`, ["kol", "shifts", "--sym", holding.symbol, "--limit", "30"]);
    candidates.push(...reversalCandidates(holding.symbol, shifts?.data?.items));

    const fresh = selectFresh(candidates, state.seen, floorMs);
    // The brief exposes only the five most recent notes per kind and has no
    // "since" filter. If a whole kind is new on a later tick, older notes may
    // have rotated out between two polls.
    if (!firstRun && brief) {
      for (const kind of ["progress", "bullish", "bearish"]) {
        const shown = (brief[kind] ?? []).length;
        const newOfKind = fresh.filter((item) => item.kind === `brief_${kind}`).length;
        if (shown >= BRIEF_NOTE_LIMIT_PER_KIND && newOfKind >= shown) {
          coverage.push({ symbol: holding.symbol, issue: "BRIEF_WINDOW_SATURATED", kind });
        }
      }
    }
    // Individual stance reversals are noise; hand the agent one tally per holding.
    const reversals = fresh.filter((item) => item.kind === "kol_reversal");
    ledgerKeys.push(...fresh.map((item) => item.key));
    holdingsOut.push({
      ...snapshot,
      brief: brief ? { headline: brief.headline ?? null, updatedAt: brief.updatedAt ?? null } : null,
      kolReversals: summarizeReversals(reversals),
      items: fresh.filter((item) => item.kind !== "kol_reversal"),
    });
  }

  const heldSet = new Set(symbols);
  const macro = safe("calendar macro", ["calendar", "macro", "--days", "3", "--limit", "50"]);
  const upcoming = safe(
    "calendar upcoming",
    ["calendar", "upcoming", "--tickers", symbols.join(","), "--days", String(EARNINGS_HORIZON_DAYS), "--limit", "50"],
  );
  const hot = safe("scout hot", ["scout", "hot", "--limit", "30"]);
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
  const candidateCount = portfolioItems.length + holdingsOut.reduce(
    (sum, holding) => sum + holding.items.length + (holding.kolReversals ? 1 : 0),
    0,
  );
  const totalValue = holdingsOut.reduce((sum, holding) => sum + (holding.positionValue ?? 0), 0);
  for (const holding of holdingsOut) {
    holding.weightPct = totalValue > 0 && holding.positionValue !== null
      ? round((holding.positionValue / totalValue) * 100, 1)
      : null;
  }
  return {
    ok: true,
    tickId,
    asOf: now.toISOString(),
    since: new Date(floorMs).toISOString(),
    firstRun,
    channel: state.channel,
    language: state.language,
    candidateCount,
    holdings: holdingsOut,
    portfolio: { totalValue: totalValue > 0 ? round(totalValue) : null, items: portfolioItems },
    coverage,
    errors,
    pending: { tickId, asOf: now.toISOString(), keys, prices },
  };
}

function cmdPoll(flags, env) {
  const state = loadState(env);
  const result = runPoll(state, makeCbk(env, state.server));
  const { pending, ...report } = result;
  writeJsonAtomic(pendingPath(env), pending);
  return report;
}

export function applyAck(state, pending, nowMs = Date.now()) {
  const stamp = pending.asOf;
  for (const key of pending.keys) state.seen[key] = stamp;
  const cutoff = nowMs - SEEN_RETENTION_DAYS * DAY_MS;
  for (const [key, at] of Object.entries(state.seen)) {
    const ms = toMs(at);
    if (ms !== null && ms < cutoff) delete state.seen[key];
  }
  for (const holding of state.holdings) {
    if (pending.prices?.[holding.symbol] !== undefined) holding.lastPrice = pending.prices[holding.symbol];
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
  const state = applyAck(loadState(env), pending);
  writeJsonAtomic(statePath(env), state);
  rmSync(file, { force: true });
  return { ok: true, acknowledged: pending.keys.length, lastCheckedAt: state.lastCheckedAt, ticks: state.ticks };
}

function cmdReset(flags, env) {
  if (flags.all === true) {
    rmSync(statePath(env), { force: true });
    rmSync(pendingPath(env), { force: true });
    return { ok: true, removed: "holdings, schedule preferences, and seen ledger" };
  }
  const state = loadState(env);
  state.seen = {};
  state.lastCheckedAt = null;
  writeJsonAtomic(statePath(env), state);
  rmSync(pendingPath(env), { force: true });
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
          [--language <tag>] [--equity-move-pct 4] [--crypto-move-pct 6] [--server <web_origin>]
  status
  poll
  ack     --tick <tickId>
  notify  --channel telegram [--text-file <path>]   (reads the message from stdin otherwise)
  reset   [--all]`;

export async function main(argv = process.argv.slice(2), env = process.env) {
  const { command, flags } = parseArgs(argv);
  switch (command) {
    case "init": return cmdInit(flags, env);
    case "status": return publicStatus(loadState(env), env);
    case "poll": return cmdPoll(flags, env);
    case "ack": return cmdAck(flags, env);
    case "notify": return cmdNotify(flags, env);
    case "reset": return cmdReset(flags, env);
    default: throw new CliError(USAGE, 1, "USAGE");
  }
}

const invokedDirectly = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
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
