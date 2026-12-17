// Data sources. Everything runs on the server so the iMac only ever loads
// one small JSON file from its own site: no third-party scripts, no CORS,
// no API keys in the browser.

const UA = "Mozilla/5.0 (compatible; home-dashboard/1.0)";

// Small in-memory cache that survives between warm function invocations.
const cache = new Map();
export async function cached(key, ttlMs, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const value = await fn();
  cache.set(key, { at: Date.now(), value });
  return value;
}

async function get(url, { type = "json", headers = {}, timeout = 8000 } = {}) {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: type === "json" ? "application/json" : "*/*", ...headers },
    signal: AbortSignal.timeout(timeout),
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return type === "json" ? res.json() : res.text();
}

const round = (n, d = 0) => (n == null || isNaN(n) ? null : Math.round(n * 10 ** d) / 10 ** d);

// ---------- time zones ----------

export function tzOffsetMin(tz, date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(date);
    const g = (t) => +parts.find((p) => p.type === t).value;
    const asUtc = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second"));
    return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
  } catch {
    return 0;
  }
}

export function ymdIn(tz, date = new Date()) {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(date); }
  catch { return date.toISOString().slice(0, 10); }
}

// ---------- place name ----------

export function placeName(lat, lon) {
  const key = `place:${lat.toFixed(2)},${lon.toFixed(2)}`;
  return cached(key, 7 * 24 * 3600e3, async () => {
    const u = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=10&accept-language=en&lat=${lat}&lon=${lon}`;
    const j = await get(u);
    const a = j.address || {};
    return a.city || a.town || a.village || a.municipality || a.county || a.state || j.name || "";
  });
}

// ---------- weather (Open-Meteo, no key) ----------

const WMO = {
  0: ["Clear", "clear"], 1: ["Mainly clear", "clear"], 2: ["Partly cloudy", "partly"], 3: ["Overcast", "cloud"],
  45: ["Fog", "fog"], 48: ["Icy fog", "fog"],
  51: ["Light drizzle", "drizzle"], 53: ["Drizzle", "drizzle"], 55: ["Heavy drizzle", "drizzle"],
  56: ["Freezing drizzle", "drizzle"], 57: ["Freezing drizzle", "drizzle"],
  61: ["Light rain", "rain"], 63: ["Rain", "rain"], 65: ["Heavy rain", "rain"],
  66: ["Freezing rain", "rain"], 67: ["Freezing rain", "rain"],
  71: ["Light snow", "snow"], 73: ["Snow", "snow"], 75: ["Heavy snow", "snow"], 77: ["Snow grains", "snow"],
  80: ["Rain showers", "rain"], 81: ["Rain showers", "rain"], 82: ["Heavy showers", "rain"],
  85: ["Snow showers", "snow"], 86: ["Heavy snow showers", "snow"],
  95: ["Thunderstorm", "storm"], 96: ["Thunderstorm, hail", "storm"], 99: ["Thunderstorm, hail", "storm"],
};
const isSnow = (c) => [71, 73, 75, 77, 85, 86].includes(c);

function wearAdvice(lo, hi, imperial) {
  const c = imperial ? (t) => (t - 32) * 5 / 9 : (t) => t;
  const low = c(lo);
  let text;
  if (low < 0) text = "Winter coat, hat, gloves";
  else if (low < 8) text = "Warm coat";
  else if (low < 14) text = "Warm jacket";
  else if (low < 19) text = "Light jacket or sweater";
  else if (low < 24) text = "Long sleeves";
  else text = "T-shirt weather";
  const spread = c(hi) - c(lo);
  const t = (v) => String(Math.round(v)).replace("-", "\u2212");
  const sub = `Feels ${t(lo)}° to ${t(hi)}°` + (spread >= 6 ? ", dress in layers" : "");
  return { text, sub };
}

export async function weather(lat, lon, imperial) {
  const key = `wx:${lat.toFixed(2)},${lon.toFixed(2)},${imperial ? "f" : "c"}`;
  return cached(key, 10 * 60e3, async () => {
    const q = new URLSearchParams({
      latitude: lat, longitude: lon, timezone: "auto", timeformat: "unixtime", forecast_days: "3",
      current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
      hourly: "temperature_2m,apparent_temperature,precipitation_probability,weather_code",
      daily: "temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,weather_code",
    });
    if (imperial) { q.set("temperature_unit", "fahrenheit"); q.set("wind_speed_unit", "mph"); }
    const j = await get(`https://api.open-meteo.com/v1/forecast?${q}`);

    const cur = j.current, h = j.hourly, d = j.daily;
    const nowS = Math.floor(Date.now() / 1000);
    const offS = j.utc_offset_seconds || 0;
    const hh = (s) => {
      const t = new Date((s + offS) * 1000);
      return String(t.getUTCHours()).padStart(2, "0") + ":" + String(t.getUTCMinutes()).padStart(2, "0");
    };

    let i0 = h.time.findIndex((t) => t > nowS - 3600);
    if (i0 < 0) i0 = 0;

    // Chart: now, then every 3 hours for the next 21 hours.
    const hourly = [];
    for (let k = 0; k < 8; k++) {
      const i = i0 + k * 3;
      if (i >= h.time.length) break;
      hourly.push({
        label: k === 0 ? "Now" : hh(h.time[i]),
        temp: round(k === 0 ? cur.temperature_2m : h.temperature_2m[i]),
        rain: h.precipitation_probability[i] ?? 0,
      });
    }

    // Advice over the next 12 hours.
    let pMax = 0, pAt = null, snowy = 0, feelLo = cur.apparent_temperature, feelHi = cur.apparent_temperature;
    for (let i = i0; i < Math.min(i0 + 12, h.time.length); i++) {
      const p = h.precipitation_probability[i] ?? 0;
      if (p > pMax) { pMax = p; pAt = h.time[i]; }
      if (isSnow(h.weather_code[i])) snowy++;
      feelLo = Math.min(feelLo, h.apparent_temperature[i]);
      feelHi = Math.max(feelHi, h.apparent_temperature[i]);
    }
    const what = snowy >= 3 ? "Snow" : "Rain";
    let rain;
    if (pMax >= 60) rain = { alert: true, icon: snowy >= 3 ? "snow" : "umbrella", text: snowy >= 3 ? "Snow likely, dress for it" : "Take an umbrella", sub: `${what} ${pMax}% around ${hh(pAt)}` };
    else if (pMax >= 30) rain = { alert: true, icon: "umbrella", text: `${what} possible`, sub: `${pMax}% around ${hh(pAt)}, a small umbrella helps` };
    else rain = { alert: false, icon: "check", text: "No rain expected", sub: "Dry for the next 12 hours" };

    const [text, icon] = WMO[cur.weather_code] || ["", "cloud"];
    const night = !cur.is_day;
    return {
      tz: j.timezone,
      offsetMin: Math.round(offS / 60),
      unit: imperial ? "F" : "C",
      windUnit: imperial ? "mph" : "km/h",
      now: {
        temp: round(cur.temperature_2m), feels: round(cur.apparent_temperature), text,
        icon: night && (icon === "clear" || icon === "partly") ? icon + "-night" : icon,
        humidity: round(cur.relative_humidity_2m), wind: round(cur.wind_speed_10m),
      },
      today: {
        max: round(d.temperature_2m_max[0]), min: round(d.temperature_2m_min[0]),
        sunrise: d.sunrise[0] * 1000, sunset: d.sunset[0] * 1000,
        sunriseLabel: hh(d.sunrise[0]),
        sunsetLabel: hh(d.sunset[0]),
        uv: round(d.uv_index_max[0]),
      },
      tomorrow: d.time[1] ? { max: round(d.temperature_2m_max[1]), min: round(d.temperature_2m_min[1]), text: (WMO[d.weather_code[1]] || [""])[0] } : null,
      hourly,
      advice: { rain, wear: wearAdvice(feelLo, feelHi, imperial) },
    };
  });
}

// ---------- markets ----------

async function coinbase(m) {
  const base = `https://api.exchange.coinbase.com/products/${encodeURIComponent(m.product)}`;
  const [ticker, candles] = await Promise.all([get(`${base}/ticker`), get(`${base}/candles?granularity=900`)]);
  const since = Date.now() / 1000 - 24 * 3600;
  const day = candles.filter((c) => c[0] >= since).reverse(); // [time, low, high, open, close, vol]
  const price = +ticker.price;
  const prev = day.length ? day[0][3] : price;
  return {
    price, prev,
    high: Math.max(...day.map((c) => c[2]), price),
    low: Math.min(...day.map((c) => c[1]), price),
    points: day.map((c) => c[4]).concat(price),
    source: "Coinbase", period: "24h", open: true,
  };
}

async function coingecko(m) {
  const id = { "BTC-USD": "bitcoin", "ETH-USD": "ethereum" }[m.product];
  if (!id) throw new Error("no CoinGecko fallback");
  const j = await get(`https://api.coingecko.com/api/v3/coins/${id}/market_chart?vs_currency=usd&days=1`);
  const pts = j.prices.map((p) => p[1]);
  return {
    price: pts[pts.length - 1], prev: pts[0], high: Math.max(...pts), low: Math.min(...pts),
    points: pts, source: "CoinGecko", period: "24h", open: true,
  };
}

async function yahoo(m) {
  const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(m.symbol)}?range=1d&interval=5m`);
  const r = j.chart.result[0];
  const meta = r.meta;
  const closes = (r.indicators.quote[0].close || []).filter((v) => v != null);
  const price = meta.regularMarketPrice ?? closes[closes.length - 1];
  const prev = meta.chartPreviousClose ?? meta.previousClose ?? closes[0];
  const reg = meta.currentTradingPeriod?.regular;
  const nowS = Date.now() / 1000;
  return {
    price, prev,
    high: meta.regularMarketDayHigh ?? Math.max(...closes),
    low: meta.regularMarketDayLow ?? Math.min(...closes),
    points: closes.length ? closes : [prev, price],
    source: "Yahoo Finance", period: "Today",
    open: reg ? nowS >= reg.start && nowS < reg.end : true,
  };
}

async function stooq(m) {
  const csv = await get(`https://stooq.com/q/l/?s=${encodeURIComponent(m.stooq)}&f=sd2t2ohlc&h&e=csv`, { type: "text" });
  const row = csv.trim().split("\n")[1].split(",");
  const [, , , o, hi, lo, c] = row.map(Number);
  if (!c) throw new Error("stooq: no data");
  return { price: c, prev: o, high: hi, low: lo, points: [o, c], source: "Stooq", period: "Since open", open: true };
}

export async function market(m) {
  const tries = m.kind === "coinbase" ? [coinbase, coingecko] : [yahoo, ...(m.stooq ? [stooq] : [])];
  let lastErr;
  for (const fn of tries) {
    try {
      const v = await cached(`mk:${fn.name}:${m.product || m.symbol}`, 60e3, () => fn(m));
      const change = v.price - v.prev;
      // Thin the line to at most 96 points; the old iMac draws it once per refresh.
      const step = Math.max(1, Math.ceil(v.points.length / 96));
      const points = v.points.filter((_, i) => i % step === 0 || i === v.points.length - 1);
      return {
        label: m.label, prefix: m.prefix ?? "", decimals: m.decimals ?? 2,
        price: v.price, prev: v.prev, change, changePct: v.prev ? (change / v.prev) * 100 : 0,
        high: v.high, low: v.low, points, source: v.source, period: v.period, open: v.open,
      };
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

// ---------- news (RSS / Atom) ----------

function decode(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
}
const tag = (block, name) => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
};

export function parseFeed(xml, max) {
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  return blocks.slice(0, max).map((b) => {
    const date = tag(b, "pubDate") || tag(b, "published") || tag(b, "updated") || tag(b, "dc:date");
    const t = Date.parse(date);
    return { title: tag(b, "title"), time: isNaN(t) ? null : t };
  }).filter((i) => i.title);
}

export async function feed(f, max) {
  const items = await cached(`news:${f.url}`, 10 * 60e3, async () => parseFeed(await get(f.url, { type: "text" }), max));
  return { name: f.name, items };
}

// ---------- Google Tasks (via the Apps Script in /google-tasks) ----------

export async function tasks(url, key, max) {
  if (!url) return { configured: false, items: [] };
  const u = new URL(url);
  if (key) u.searchParams.set("key", key);
  const j = await cached("tasks", 60e3, () => get(u.toString(), { timeout: 12000 }));
  if (j.error) throw new Error(j.error);
  return { configured: true, items: (j.tasks || []).slice(0, max) };
}

export function dueLabel(due, tz) {
  if (!due) return { label: "", overdue: false };
  const d = due.slice(0, 10); // Google Tasks keeps the date only
  const today = ymdIn(tz);
  const tmr = ymdIn(tz, new Date(Date.now() + 864e5));
  if (d < today) return { label: "Overdue", overdue: true };
  if (d === today) return { label: "Today", overdue: false };
  if (d === tmr) return { label: "Tomorrow", overdue: false };
  const dt = new Date(d + "T12:00:00Z");
  return {
    label: dt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }),
    overdue: false,
  };
}
