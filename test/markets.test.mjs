// Market ranges, market hours and backups, against stand-ins for Coinbase and Yahoo Finance.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMarkets, yearBefore, parseRanges, rangeOf, yahooShort, coinbaseShort } from "../lib/markets.mjs";

const BTC = { label: "BTC-USD", kind: "coinbase", product: "BTC-USD", prefix: "$", decimals: 0 };
const SPX = { label: "S&P 500", kind: "yahoo", symbol: "^GSPC", stooq: "^spx", decimals: 2 };
const DAY = 86400, at = (iso) => Date.parse(iso) / 1000;
const range = (a, b, step) => Array.from({ length: Math.max(0, Math.ceil((b - a) / step)) }, (_, i) => a + i * step);

// Coinbase: every day closes at 1000 + the days since 2025-12-01. One day has a spike, another a dip.
const closeOf = (t) => 1000 + Math.floor((t - at("2025-12-01T00:00:00Z")) / DAY);
function coinbase(w) {
  return (url) => {
    const u = new URL(url), q = u.searchParams;
    if (u.pathname.endsWith("/ticker")) return { price: String(w.price ?? 1400), time: new Date(w.now * 1000).toISOString() };
    if (q.get("granularity") === "900") {
      const from = Math.floor((w.now - 1.2 * DAY) / 900) * 900;
      return range(from, w.now, 900).filter((t) => !(w.missing || []).includes(t)).map((t) => [t, 1290, 1410, 1300, 1350, 1]).reverse();
    }
    const a = at(q.get("start")), b = at(q.get("end"));
    assert.ok((b - a) / DAY < 300, "more than 300 candles in one request");
    return range(a, b + 1, DAY).filter((t) => t < w.now - (w.late ? 2 * DAY : 0)).map((t) => {
      const c = closeOf(t), day = new Date(t * 1000).toISOString().slice(0, 10);
      return [t, day === "2026-06-01" ? 500 : c - 5, day === "2026-07-01" ? 9000 : c + 5, c, c, 1];
    }).reverse();
  };
}

// Yahoo Finance: New York sessions, 09:30 to 16:00, except on holidays.
const HOLIDAYS = ["2026-12-25"];
const open_ = (day) => at(`${day}T14:30:00Z`);   // winter time
const trades = (day) => ![0, 6].includes(new Date(day).getUTCDay()) && !HOLIDAYS.includes(day);
const dayOf = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const price = (day) => 5000 + Math.floor((at(`${day}T00:00:00Z`) - at("2025-12-01T00:00:00Z")) / DAY);
function yahoo(w) {
  return (url) => {
    const q = new URL(url).searchParams, days = range(at("2025-12-01T00:00:00Z"), w.now, DAY).map(dayOf).filter((d) => trades(d) && open_(d) < w.now);
    const make = (bars, meta) => ({ chart: { result: [{ meta: { exchangeTimezoneName: "America/New_York", ...meta }, timestamp: bars.map((b) => b[0]), indicators: { quote: [{ open: bars.map((b) => b[1]), high: bars.map((b) => b[2]), low: bars.map((b) => b[3]), close: bars.map((b) => b[4]) }] } }] } });
    if (q.get("interval") === "1d") return make(days.map((d) => [open_(d), price(d), price(d) + (d === "2026-03-02" ? 900 : 9), price(d) - 9, price(d)]), {});
    const day = days[days.length - 1], end = open_(day) + 6.5 * 3600, last = Math.min(w.now, end), before = days[days.length - 2];
    const bars = range(open_(day), last, 300).map((t, i) => [t, price(day), price(day) + 3, price(day) - 3, i === 4 ? null : price(day) + 1]);
    return make(w.empty && q.get("range") === "1d" ? [] : bars, {
      regularMarketPrice: price(day) + 2, regularMarketTime: last, regularMarketDayHigh: price(day) + 20, regularMarketDayLow: price(day) - 20,
      chartPreviousClose: price(before), currentTradingPeriod: { regular: { start: open_(dayOf(w.now)), end: open_(dayOf(w.now)) + 6.5 * 3600 } },
      tradingPeriods: [[{ start: open_(day), end }]],
    });
  };
}

function world(iso, more = {}) {
  const w = { now: at(iso), down: [], calls: [], kv: new Map(), ...more };
  const fetcher = async (url) => {
    w.calls.push(url);
    const host = new URL(url).host;
    if (w.down.some((d) => url.includes(d))) throw new Error(`${host} answered 500`);
    if (host.includes("coinbase")) return coinbase(w)(url);
    if (host.includes("yahoo")) return yahoo(w)(url);
    if (host.includes("coingecko")) return { bitcoin: { usd: 1500 } };
    return "Symbol,Date,Time,Open,High,Low,Close\n^SPX,2026-12-28,17:00:00,1,2,0,5555.5\n";
  };
  const store = { get: async (k) => structuredClone(w.kv.get(k) ?? null), set: async (k, v) => { w.kv.set(k, structuredClone(v)); } };
  w.fresh = () => { w.market = createMarkets({ fetcher, store, clock: () => w.now * 1000 }).market; };   // another server, same store
  w.fresh();
  return w;
}
const sane = (v) => {
  assert.ok(v.p.length > 1 && v.p.length === v.t.length);
  assert.ok([...v.p, ...v.t, v.start, v.high, v.low].every(Number.isFinite));
  assert.ok(v.t.every((t, i) => !i || t > v.t[i - 1]), "times go up");
  assert.ok(v.high >= Math.max(...v.p) && v.low <= Math.min(...v.p), "High and Low hold every point");
};

test("a year before: the same date, also in and after a leap year", () => {
  assert.equal(yearBefore("2026-12-28"), "2025-12-28");
  assert.equal(yearBefore("2028-02-29"), "2027-02-28");
  assert.equal(yearBefore("2028-03-01"), "2027-03-01");
});

test("BTC, 12 months: a close for every day, the latest price last, real highs and lows", async () => {
  const w = world("2026-12-28T17:52:00Z"), m = await w.market(BTC, "12m"), v = m.view;
  sane(v);
  assert.equal(v.t.length, 366);                              // December 28 to December 27, and now
  assert.equal(dayOf(v.t[0]), "2025-12-28");
  assert.equal(v.start, closeOf(v.t[0]));
  assert.equal(v.p[0], v.start);
  assert.deepEqual([v.p.at(-1), v.t.at(-1), m.price], [1400, w.now, 1400]);
  assert.deepEqual([v.high, v.low], [9000, 500]);             // from the candles, not from the closes
});

test("BTC, 24 hours: every 15 minutes, against the price 24 hours ago", async () => {
  const w = world("2026-12-28T17:52:00Z"), { view: v, open } = await w.market(BTC, "24h");
  sane(v);
  assert.equal(open, true);
  assert.equal(v.start, 1300);
  assert.ok(w.now - v.t[0] <= DAY && w.now - v.t[0] > DAY - 900);
  assert.ok(v.t.slice(1, -1).every((t, i, a) => !i || t - a[i - 1] === 900));
  assert.deepEqual([v.high, v.low], [1410, 1290]);
});

test("a missing interval is left out, not filled in", () => {
  const now = at("2026-12-28T12:00:00Z"), list = range(now - DAY, now, 900).filter((_, i) => i !== 10).map((t) => [t, 9, 11, 10, 10, 1]).reverse();
  const v = coinbaseShort({ price: "10", time: "2026-12-28T12:00:00Z" }, list, now);
  assert.equal(v.t.length, 96);
  assert.equal(Math.max(...v.t.map((t, i) => (i ? t - v.t[i - 1] : 0))), 1800);
});

test("the year is asked for once a day, the price once a minute", async () => {
  const w = world("2026-12-28T17:52:00Z");
  await Promise.all([w.market(BTC, "12m"), w.market(BTC, "24h")]);
  const days = () => w.calls.filter((c) => c.includes("granularity=86400")).length, prices = () => w.calls.filter((c) => c.includes("ticker")).length;
  assert.deepEqual([days(), prices()], [2, 1]);
  w.now += 300; w.price = 1450;
  assert.equal((await w.market(BTC, "12m")).view.p.at(-1), 1450);
  w.fresh();
  await w.market(BTC, "12m");
  assert.equal(days(), 2);                                    // another server finds it in the store
  w.now += 0.5 * DAY;
  const v = (await w.market(BTC, "12m")).view;
  assert.equal(days(), 4);
  assert.equal(dayOf(v.t[0]), "2025-12-29");
});

test("just after midnight, yesterday's candle may be late: shown without it, asked again soon", async () => {
  const w = world("2026-12-28T00:01:00Z", { late: true });
  sane((await w.market(BTC, "12m")).view);
  assert.equal(w.kv.has("history/BTC-USD"), false);
  w.late = false; w.now += 360;
  assert.equal(dayOf((await w.market(BTC, "12m")).view.t.at(-2)), "2026-12-27");
  assert.equal(w.kv.has("history/BTC-USD"), true);
});

test("S&P 500, market open: today against the previous close", async () => {
  const w = world("2026-12-28T17:52:00Z"), m = await w.market(SPX, "24h"), v = m.view;
  sane(v);
  assert.deepEqual([m.open, m.session], [true, "2026-12-28"]);
  assert.equal(v.start, price("2026-12-24"));                 // Friday was a holiday, then the weekend
  assert.deepEqual([v.high, v.low], [price("2026-12-28") + 20, price("2026-12-28") - 20]);
  assert.equal(v.t[0], open_("2026-12-28"));
  assert.equal(v.t.at(-1), w.now);
  assert.equal(v.t.includes(open_("2026-12-28") + 5 * 300), false);   // the empty bar
});

for (const [name, now, session] of [
  ["after hours", "2026-12-28T23:00:00Z", "2026-12-28"], ["before the open", "2026-12-29T12:00:00Z", "2026-12-28"],
  ["weekend", "2026-12-27T17:00:00Z", "2026-12-24"], ["holiday, during market hours", "2026-12-25T17:00:00Z", "2026-12-24"],
]) test(`S&P 500, ${name}: closed, with the last session`, async () => {
  const w = world(now), m = await w.market(SPX, "24h");
  sane(m.view);
  assert.deepEqual([m.open, m.session], [false, session]);
  assert.equal(m.view.t.at(-1), open_(session) + 6.5 * 3600);
  assert.equal(m.view.start, price(session === "2026-12-24" ? "2026-12-23" : "2026-12-24"));
  const y = (await w.market(SPX, "12m")).view;
  sane(y);
  assert.equal(dayOf(y.t.at(-1)), session);
});

test("S&P 500, 12 months: trading days only, from the last close on or before that date", async () => {
  const w = world("2026-12-28T17:52:00Z"), v = (await w.market(SPX, "12m")).view;
  sane(v);
  assert.equal(dayOf(v.t[0]), "2025-12-26");                  // December 28, 2025 was a Sunday
  assert.equal(v.start, price("2025-12-26"));
  assert.ok(v.t.every((t) => trades(dayOf(t))));
  assert.equal(v.high, price("2026-03-02") + 900);
  assert.equal(new Set(v.t.map(dayOf)).size, v.t.length);
});

test("S&P 500 before the first trade of the day: the session before", async () => {
  const w = world("2026-12-29T14:29:00Z", { empty: true }), m = await w.market(SPX, "24h");
  sane(m.view);
  assert.equal(m.session, "2026-12-28");
});

test("several days in one answer: only the last session, its start left to the daily prices", () => {
  const bars = [open_("2026-12-23"), open_("2026-12-24"), open_("2026-12-24") + 300];
  const v = yahooShort({ chart: { result: [{ meta: {}, timestamp: bars, indicators: { quote: [{ open: [1, 2, 3], high: [1, 2, 9], low: [1, 1, 3], close: [1, 2, 3] }] } }] } }, at("2026-12-25T12:00:00Z"));
  assert.deepEqual([v.session, v.start, v.price, v.high, v.low, v.open], ["2026-12-24", null, 3, 9, 1, false]);
});

test("source down: the last good line with the backup's price, for an hour", async () => {
  const w = world("2026-12-28T17:52:00Z");
  await w.market(BTC, "12m");
  w.down = ["coinbase"]; w.now += 600; w.fresh();
  for (const r of ["24h", "12m"]) {
    const m = await w.market(BTC, r);
    sane(m.view);
    assert.deepEqual([m.price, m.source, m.view.p.at(-1)], [1500, "CoinGecko", 1500]);
  }
  w.now += 3600;
  const m = await w.market(BTC, "24h");
  assert.deepEqual([m.price, m.view], [1500, null]);          // a price, but no made-up line
});

test("everything down: an error, never an empty line", async () => {
  const w = world("2026-12-28T17:52:00Z", { down: ["coinbase", "coingecko"] });
  await assert.rejects(w.market(BTC, "12m"));
});

test("only the year is missing: 24 hours still works", async () => {
  const w = world("2026-12-28T17:52:00Z", { down: ["granularity=86400"] });
  assert.equal((await w.market(BTC, "12m")).view, null);
  sane((await w.market(BTC, "24h")).view);
});

test("a market younger than a year has no 12-month range", async () => {
  const w = world("2026-06-01T12:00:00Z");
  const m = createMarkets({ clock: () => w.now * 1000, store: { get: async () => null, set: async () => {} }, fetcher: async (u) => {
    const r = coinbase(w)(u);
    return Array.isArray(r) ? r.filter((c) => c[0] > at("2026-01-01T00:00:00Z")) : r;
  } });
  assert.equal((await m.market(BTC, "12m")).view, null);
});

test("saved ranges: only known ones count, 12 months is the default", () => {
  assert.deepEqual(parseRanges("BTC-USD:24h,^GSPC:12m,X:9y,:24h,junk"), { "BTC-USD": "24h", "^GSPC": "12m" });
  assert.equal(rangeOf({ "BTC-USD": "24h" }, BTC), "24h");
  for (const r of [null, {}, { "BTC-USD": "1y" }, parseRanges("__proto__:24h")]) assert.equal(rangeOf(r, BTC), "12m");
});

test("the daily change starts at the same price in both ranges", async () => {
  for (const m of [BTC, SPX]) {
    const { market } = world("2026-12-28T16:00:00Z"), day = await market(m, "24h"), year = await market(m, "12m");
    assert.ok(day.dayStart > 0);
    assert.equal(day.dayStart, day.view.start);
    assert.equal(year.dayStart, day.dayStart);
    assert.notEqual(year.view.start, year.dayStart);
  }
});
