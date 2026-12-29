// Market prices in two ranges:
//   24h   the last 24 hours, or the latest session of a market that closes. A point every 5 or 15 minutes
//   12m   one closing price a day for 12 months, and the latest price as the last point
//
// Both ranges are built from two things: the short range (cached for a minute) and the daily history
// (kept for the day in Netlify Blobs, shared by everyone). A new price therefore never reloads the year.
// Nothing is estimated: a missing price is left out, and High and Low are the real ones of every day or interval.

import { store as open } from "./store.mjs";
import { get, tzOffsetMin, ymdIn } from "./sources.mjs";

export const RANGES = ["12m", "24h"];
export const DEFAULT_RANGE = "12m";
export const marketKey = (m) => m.product || m.symbol;

const MIN = 60, DAY = 86400;
const FRESH = 60e3;            // the latest price
const RETRY = 5 * 60e3;        // before asking again for a history that was not complete
const LAST_GOOD = 3600e3;      // how long the last short range may stand in for a failed one
const KEEP_EVERY = 10 * 60e3;  // how often that last short range is written down

const ymd = (s) => new Date(s * 1000).toISOString().slice(0, 10);
const sec = (day) => Date.parse(day + "T00:00:00Z") / 1000;
const real = (v) => typeof v === "number" && isFinite(v);

// The same date a year earlier. February 29 becomes February 28.
export function yearBefore(day) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y - 1, m - 1, m === 2 && d === 29 ? 28 : d)).toISOString().slice(0, 10);
}

const highest = (list) => list.reduce((a, b) => Math.max(a, b), -Infinity);
const lowest = (list) => list.reduce((a, b) => Math.min(a, b), Infinity);

// ---------- Coinbase: open all the time ----------

// candles: [time, low, high, open, close, volume], newest first
export function coinbaseShort(ticker, candles, nowS) {
  const price = +ticker.price;
  const list = candles.filter((c) => c[0] >= nowS - DAY && c[0] <= nowS).sort((a, b) => a[0] - b[0]);
  if (!real(price) || price <= 0 || !list.length) throw new Error("Coinbase: no prices");
  const at = Math.floor(Date.parse(ticker.time) / 1000) || nowS;
  const t = [list[0][0]], p = [list[0][3]];
  for (const c of list) if (c[0] + 15 * MIN < at) { t.push(c[0] + 15 * MIN); p.push(c[4]); }
  t.push(at); p.push(price);
  return {
    source: "Coinbase", price, at, day: ymd(nowS), open: true, session: null,
    start: list[0][3], high: highest([price, ...list.map((c) => c[2])]), low: lowest([price, ...list.map((c) => c[1])]),
    t, p,
    bars: list.map((c) => [c[0], c[2], c[1]]),   // for the High and Low of the day in progress
  };
}

async function coinbase(m, nowS, fetcher) {
  const base = `https://api.exchange.coinbase.com/products/${encodeURIComponent(m.product)}`;
  const [ticker, candles] = await Promise.all([fetcher(`${base}/ticker`), fetcher(`${base}/candles?granularity=900`)]);
  return coinbaseShort(ticker, candles, nowS);
}

// Every finished day (UTC) since a week before the start. 300 candles is the most one request returns.
async function coinbaseDays(m, today, fetcher) {
  const base = `https://api.exchange.coinbase.com/products/${encodeURIComponent(m.product)}/candles?granularity=${DAY}`;
  const from = sec(yearBefore(today)) - 7 * DAY, to = sec(today) - DAY, asks = [];
  for (let a = from; a <= to; a += 250 * DAY) {
    asks.push(fetcher(`${base}&start=${new Date(a * 1000).toISOString()}&end=${new Date(Math.min(to, a + 249 * DAY) * 1000).toISOString()}`));
  }
  const days = new Map();
  for (const c of (await Promise.all(asks)).flat()) if (c[0] >= from && c[0] <= to) days.set(ymd(c[0]), [ymd(c[0]), c[4], c[2], c[1]]);
  return [...days.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

// ---------- Yahoo Finance: opens and closes ----------

const YAHOO = (m) => `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(m.symbol)}`;

function yahooBars(j) {
  const r = j?.chart?.result?.[0];
  if (!r) throw new Error("Yahoo Finance: no data");
  const q = r.indicators?.quote?.[0] || {}, tz = r.meta.exchangeTimezoneName || "America/New_York";
  const bars = (r.timestamp || []).map((t, i) => ({ t, open: q.open?.[i], high: q.high?.[i], low: q.low?.[i], close: q.close?.[i] }))
    .filter((b) => real(b.close));
  return { meta: r.meta, tz, bars };
}

// The latest session that has prices, so on a weekend or holiday that is the one before.
export function yahooShort(j, nowS) {
  const { meta, tz, bars } = yahooBars(j);
  if (!bars.length) throw new Error("Yahoo Finance: no session");
  const dayOf = (t) => ymdIn(tz, new Date(t * 1000));
  const day = dayOf(bars[bars.length - 1].t), list = bars.filter((b) => dayOf(b.t) === day), before = bars.filter((b) => dayOf(b.t) < day);
  const periods = [...(meta.tradingPeriods || []).flat(2), ...(meta.tradingPeriods?.regular || []).flat(), meta.currentTradingPeriod?.regular].filter((x) => x && x.start);
  const hours = periods.find((x) => dayOf(x.start) === day);
  // The quote belongs to this session, unless Yahoo is already on the next one.
  const mine = real(meta.regularMarketPrice) && (!meta.regularMarketTime || dayOf(meta.regularMarketTime) === day);
  const last = list[list.length - 1], end = hours ? hours.end : Infinity;
  const price = mine ? meta.regularMarketPrice : last.close;
  const at = Math.min(mine && meta.regularMarketTime ? meta.regularMarketTime : last.t + 5 * MIN, end);
  const t = [], p = [];
  if (real(list[0].open)) { t.push(list[0].t); p.push(list[0].open); }
  for (const b of list) if (b.t + 5 * MIN < at) { t.push(b.t + 5 * MIN); p.push(b.close); }
  t.push(at); p.push(price);
  const start = before.length ? null : meta.chartPreviousClose ?? meta.previousClose;   // null: from the history, see short()
  return {
    source: "Yahoo Finance", price, at, day, session: day, tz,
    // No trade for half an hour means closed, whatever the timetable says (holidays, short days).
    open: !!hours && nowS >= hours.start && nowS < hours.end && nowS - at < 30 * MIN,
    start: real(start) ? start : null,
    high: highest([price, ...(mine && real(meta.regularMarketDayHigh) ? [meta.regularMarketDayHigh] : []), ...list.map((b) => b.high).filter(real)]),
    low: lowest([price, ...(mine && real(meta.regularMarketDayLow) ? [meta.regularMarketDayLow] : []), ...list.map((b) => b.low).filter(real)]),
    t, p,
  };
}

async function yahoo(m, nowS, fetcher) {
  const today = await fetcher(`${YAHOO(m)}?range=1d&interval=5m`);
  try { return yahooShort(today, nowS); }
  catch { return yahooShort(await fetcher(`${YAHOO(m)}?range=5d&interval=5m`), nowS); }   // before the first trade of a day
}

// Every trading day before `today` (the day of the latest session), since a while before the start.
async function yahooDays(m, today, fetcher) {
  const from = sec(yearBefore(today)) - 14 * DAY;
  const { tz, bars } = yahooBars(await fetcher(`${YAHOO(m)}?period1=${from}&period2=${sec(today) + DAY}&interval=1d`));
  const days = new Map();
  for (const b of bars) {
    const day = ymdIn(tz, new Date(b.t * 1000));
    if (day < today) days.set(day, [day, b.close, real(b.high) ? b.high : b.close, real(b.low) ? b.low : b.close]);
  }
  return [...days.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

// ---------- backups: the latest price only ----------

async function coingecko(m, fetcher) {
  const id = { "BTC-USD": "bitcoin", "ETH-USD": "ethereum" }[m.product];
  if (!id) throw new Error("no CoinGecko backup");
  const j = await fetcher(`https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd`);
  return { source: "CoinGecko", price: j[id].usd };
}

async function stooq(m, fetcher) {
  if (!m.stooq) throw new Error("no Stooq backup");
  const csv = await fetcher(`https://stooq.com/q/l/?s=${encodeURIComponent(m.stooq)}&f=sd2t2ohlc&h&e=csv`, { type: "text" });
  return { source: "Stooq", price: +csv.trim().split("\n")[1].split(",")[6] };
}

// ---------- the two ranges ----------

// days: [date, close, high, low] of finished days. The range starts at the close on the same date
// last year, or on the last trading day before it, so High and Low count from the day after.
export function yearRange(now, days) {
  const first = yearBefore(now.day);
  let i = -1;
  for (let k = 0; k < days.length; k++) if (days[k][0] <= first) i = k;
  if (i < 0) throw new Error("no history for 12 months");
  const list = days.slice(i).filter((d) => d[0] < now.day), after = list.slice(1);
  // The day in progress: since the last finished day for a market that never closes, else its session.
  const since = sec(list[list.length - 1][0]) + DAY;
  const bars = now.bars ? now.bars.filter((b) => b[0] >= since) : [[0, now.high, now.low]];
  return {
    start: list[0][1],
    high: highest([now.price, ...after.map((d) => d[2]), ...bars.map((b) => b[1])]),
    low: lowest([now.price, ...after.map((d) => d[3]), ...bars.map((b) => b[2])]),
    t: list.map((d) => sec(d[0])).concat(now.session ? sec(now.day) : now.at),
    p: list.map((d) => d[1]).concat(now.price),
  };
}

const short8 = (v) => +v.toPrecision(8);   // 7430.93017578125 -> 7430.9302
const shortRange = (now) => ({ start: now.start, high: now.high, low: now.low, t: now.t, p: now.p });

export function createMarkets({ fetcher = get, store = blobs(), clock = Date.now } = {}) {
  const memory = new Map();
  const remember = (k, value, until) => { memory.set(k, { value, until }); return value; };
  const recall = (k) => { const hit = memory.get(k); return hit && hit.until > clock() ? hit.value : null; };
  // One request at a time for the same thing, also when both ranges ask at once.
  const running = new Map();
  function once(k, fn) {
    if (!running.has(k)) running.set(k, fn().finally(() => running.delete(k)));
    return running.get(k);
  }

  const daysOf = (m) => (m.kind === "coinbase" ? coinbaseDays : yahooDays);

  // Is there a price for every day it should have? Yesterday can arrive a little late.
  const complete = (m, day, days) => m.kind !== "coinbase" || (days.length && days[days.length - 1][0] === ymd(sec(day) - DAY));

  function history(m, day) {
    const id = marketKey(m), k = `days:${id}:${day}`;
    return once(k, async () => {
      const hit = recall(k);
      if (hit) return hit;
      const saved = await store.get(`history/${id}`);
      if (saved && saved.day === day) return remember(k, saved.days, clock() + DAY * 1000);
      let days;
      try {
        days = await daysOf(m)(m, day, fetcher);
        if (!days.length) throw new Error(`${id}: no daily prices`);
      } catch (e) {
        // Yesterday's copy lacks one day at most a few hours old; older than that would leave a hole.
        if (saved && sec(day) - sec(saved.day) <= (m.kind === "coinbase" ? 1 : 4) * DAY && saved.days.length) return remember(k, saved.days, clock() + RETRY);
        throw e;
      }
      if (!complete(m, day, days)) return remember(k, days, clock() + RETRY);
      await store.set(`history/${id}`, { day, days });
      return remember(k, days, clock() + DAY * 1000);
    });
  }

  // The latest price and the short range.
  function short(m) {
    const id = marketKey(m), k = `now:${id}`;
    return once(k, async () => {
      const hit = recall(k);
      if (hit) return hit;
      const nowS = Math.floor(clock() / 1000);
      try {
        const v = await (m.kind === "coinbase" ? coinbase : yahoo)(m, nowS, fetcher);
        if (v.start == null) {   // the close before this session, from the daily prices
          const days = (await history(m, v.day)).filter((d) => d[0] < v.day);
          v.start = days[days.length - 1][1];
        }
        if (!recall(`kept:${id}`)) { remember(`kept:${id}`, true, clock() + KEEP_EVERY); await store.set(`last/${id}`, { at: clock(), v }); }
        memory.set(`good:${id}`, { value: { at: clock(), v }, until: Infinity });
        return remember(k, v, clock() + FRESH);
      } catch (e) {
        const good = memory.get(`good:${id}`)?.value || (await store.get(`last/${id}`));
        const usable = good && (clock() - good.at < LAST_GOOD || (good.v.session && !good.v.open && clock() - good.at < 12 * LAST_GOOD));
        const quote = await (m.kind === "coinbase" ? coingecko : stooq)(m, fetcher).catch(() => null);
        const price = quote && real(quote.price) && quote.price > 0 ? quote.price : null;
        if (!usable && price == null) throw e;
        if (!usable) return remember(k, { source: quote.source, price, open: true, only: true }, clock() + FRESH);
        const v = { ...good.v };
        if (price != null && v.open) {
          const at = v.session ? v.at : nowS;
          Object.assign(v, { source: quote.source, price, at, high: Math.max(v.high, price), low: Math.min(v.low, price), t: v.t.concat(at), p: v.p.concat(price) });
        }
        return remember(k, v, clock() + FRESH);
      }
    });
  }

  // What a tile shows. view is null when there is a price but no line to draw for this range.
  async function market(m, range) {
    const now = await short(m);
    let view = null, error = null;
    if (!now.only) {
      try { view = range === "24h" ? shortRange(now) : yearRange(now, await history(m, now.day)); }
      catch (e) { error = e.message; }
    }
    if (view) view.p = view.p.map(short8);
    return {
      key: marketKey(m), label: m.label, prefix: m.prefix ?? "", decimals: m.decimals ?? 2,
      price: now.price, at: now.at ?? null, source: now.source, open: now.open,
      session: now.session || null, tz: now.tz || null, offsetMin: now.tz ? tzOffsetMin(now.tz, new Date(now.at * 1000)) : null,
      allDay: m.kind === "coinbase",
      // Where the daily change starts, whatever the range: 24 hours ago, or the close before the session.
      dayStart: now.start ?? null,
      range, view, ...(error ? { reason: error } : {}),
    };
  }
  return { market };
}

// Netlify Blobs: markets/history/<key> and markets/last/<key>. Without them the source is asked again.
function blobs() {
  return {
    async get(k) { try { return await open("markets").get(k, { type: "json" }); } catch (e) { console.log("markets:", e.message); return null; } },
    async set(k, v) { try { await open("markets").setJSON(k, v); } catch (e) { console.log("markets:", e.message); } },
  };
}

let shared = null;
export const market = (m, range) => (shared ||= createMarkets()).market(m, range);

// ---------- the saved choice ----------

export const validRange = (r) => RANGES.includes(r);
// "BTC-USD:24h,^GSPC:12m" from a browser that is not signed in.
export function parseRanges(text) {
  const out = {};
  for (const part of String(text || "").slice(0, 400).split(",")) {
    const i = part.lastIndexOf(":");
    if (i > 0 && validRange(part.slice(i + 1))) out[part.slice(0, i)] = part.slice(i + 1);
  }
  return out;
}
export const rangeOf = (ranges, m) => (ranges && Object.hasOwn(ranges, marketKey(m)) && validRange(ranges[marketKey(m)]) ? ranges[marketKey(m)] : DEFAULT_RANGE);
