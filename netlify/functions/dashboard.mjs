// GET /api/dashboard
// Returns everything the page shows in one JSON response.
// Location, in order: ?lat=&lon= (from the page URL), DEFAULT_LAT/DEFAULT_LON env,
// then the visitor's IP location that Netlify provides. No browser prompt needed.

import { CONFIG } from "../../lib/config.mjs";
import { weather, placeName, tzOffsetMin, dueLabel, ymdIn } from "../../lib/sources.mjs";
import { market, rangeOf, parseRanges } from "../../lib/markets.mjs";
import { newsCards } from "../../lib/news.mjs";
import { authEnabled, authMissing, currentUser, connection } from "../../lib/auth.mjs";
import { googleTasks } from "../../lib/google.mjs";
import { getSettings } from "../../lib/settings.mjs";
import { getLook } from "../../lib/simple.mjs";
import { inspiration } from "../../lib/inspiration/index.mjs";

const num = (v) => (v == null || v === "" || isNaN(+v) ? null : +v);

// Problems go to the log. The page never gets a raw error.
async function settle(promise, what) {
  try { return await promise; }
  catch (e) { console.log(`${what}:`, e.message); return null; }
}

// The small "Connect" link next to a fallback: only when access is missing, never for a
// temporary error, on a paired device, or after the person dismissed it.
async function connectLink(user, settings, service) {
  if (user.paired || settings.dismissed[service]) return null;
  const { status } = await connection(user, service);
  return status === "ok" ? null : { service, again: status !== "none" };
}

async function inspirationCard(user, date) {
  const settings = await getSettings(user);
  const { tile, backup, error } = await inspiration({ user, settings, date });
  return { tile, backup, link: error && settings.source === "mine" ? await connectLink(user, settings, "drive") : null };
}

async function tasksCard(user, tz) {
  try {
    const t = await googleTasks(user);
    return { multiList: t.multiList, items: t.items.map((i) => ({ title: i.title, list: i.list, ...dueLabel(i.due, tz) })) };
  } catch (e) {
    console.log("tasks:", e.message);
    return { news: true, link: await connectLink(user, await getSettings(user), "tasks") };
  }
}

export default async (req, context) => {
  const q = new URL(req.url).searchParams;
  const env = process.env;
  const geo = context.geo || {};

  let lat = num(q.get("lat")), lon = num(q.get("lon")), place = q.get("place") || "";
  const fromUrl = lat != null && lon != null;
  if (!fromUrl) {
    lat = num(env.DEFAULT_LAT) ?? num(geo.latitude);
    lon = num(env.DEFAULT_LON) ?? num(geo.longitude);
    if (lat == null || lon == null) { lat = 50.08; lon = 14.42; } // Prague, last resort
    if (!place) place = (num(env.DEFAULT_LAT) != null ? env.DEFAULT_PLACE : geo.city) || env.DEFAULT_PLACE || "";
  }
  const imperial = (q.get("units") || env.UNITS || "") === "f";

  const user = await currentUser(req).catch((e) => { console.log("session:", e.message); return null; });

  // The range of each market tile: from the account, or from this browser when signed out.
  const ranges = user ? getSettings(user).then((s) => s.ranges).catch(() => null) : Promise.resolve(parseRanges(q.get("ranges")));

  // The day changes at midnight where the person is.
  const wxSoon = settle(weather(lat, lon, imperial), "weather");
  const tzSoon = wxSoon.then((wx) => wx?.tz || geo.timezone || env.TZ_NAME || "Europe/Prague");

  const [wx, tz, name, markets, news, tasks, insp, look] = await Promise.all([
    wxSoon, tzSoon,
    place ? place : settle(placeName(lat, lon), "place"),
    Promise.all(CONFIG.markets.slice(0, 2).map((m) => settle(ranges.then((r) => market(m, rangeOf(r, m))), m.label).then((v) => v || { label: m.label, error: true }))),
    newsCards(),
    user ? tzSoon.then((t) => settle(tasksCard(user, t), "tasks card")) : null,
    tzSoon.then((t) => settle(inspirationCard(user, ymdIn(t)), "inspiration card")),
    user ? settle(getLook(user), "layout") : null,
  ]);

  const now = Date.now();

  const body = {
    v: 1,
    deploy: context.deploy?.id || process.env.DEPLOY_ID || "",
    // Google Analytics 4. Cookies only after the visitor allows them, or always with GA_COOKIES=on.
    ga: /^G-[A-Z0-9]{4,}$/.test(CONFIG.ga) ? CONFIG.ga : null,
    gtm: /^GTM-[A-Z0-9]{4,}$/.test(CONFIG.gtm) ? CONFIG.gtm : null,
    gaCookies: env.GA_COOKIES === "on",
    now,
    place: name || "",
    tz,
    offsetMin: wx?.offsetMin ?? tzOffsetMin(tz),
    clocks: CONFIG.clocks.map((c) => ({ label: c.label, offsetMin: tzOffsetMin(c.tz) })),
    weather: wx,
    markets,
    news: news.map((n) => ({
      name: n.name,
      items: n.items.map((i) => ({ title: i.title, ageMin: i.time ? Math.max(0, Math.round((now - i.time) / 60000)) : null })),
    })),
    // Signed in: personal cards. Signed out: the public dashboard.
    auth: { enabled: authEnabled(), name: user ? user.name : null, paired: !!user?.paired, ...(authEnabled() ? {} : { missing: authMissing() }) },
    // { items } or { news: true, link }: then the second news card takes the place of Reminders.
    tasks: user ? tasks || { news: true, link: null } : null,
    inspiration: insp,
    // { base, saved } from layout.mjs. Null: signed out, or not known right now.
    layout: look && look.layout,
    // { on, prices, at } from simple.mjs. Null: the same.
    simple: look && look.simple,
  };

  return new Response(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
};

export const config = { path: "/api/dashboard" };
