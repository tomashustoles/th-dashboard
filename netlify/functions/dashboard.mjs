// GET /api/dashboard
// Returns everything the page shows in one JSON response.
// Location, in order: ?lat=&lon= (from the page URL), DEFAULT_LAT/DEFAULT_LON env,
// then the visitor's IP location that Netlify provides. No browser prompt needed.

import { CONFIG } from "../../lib/config.mjs";
import { weather, market, feed, placeName, tzOffsetMin, dueLabel } from "../../lib/sources.mjs";
import { authEnabled, authMissing, currentUser } from "../../lib/auth.mjs";
import { googleTasks, driveInspiration, INSPIRATION_FOLDER } from "../../lib/google.mjs";

// Why a personal card failed, in words the person can act on.
const reasonOf = (errors, what) => (errors.find((e) => e.startsWith(what + ": ")) || "").slice(what.length + 2);
const notAllowed = (user, scope, name) =>
  user.scope && !user.scope.includes(scope)
    ? `You didn't allow ${name} when you signed in. Sign out, sign in again and tick ${name} on Google's permission screen.`
    : "";

const num = (v) => (v == null || v === "" || isNaN(+v) ? null : +v);

async function settle(promise, errors, what) {
  try { return await promise; }
  catch (e) { errors.push(`${what}: ${e.message}`); return null; }
}

export default async (req, context) => {
  const q = new URL(req.url).searchParams;
  const env = process.env;
  const geo = context.geo || {};
  const errors = [];

  let lat = num(q.get("lat")), lon = num(q.get("lon")), place = q.get("place") || "";
  const fromUrl = lat != null && lon != null;
  if (!fromUrl) {
    lat = num(env.DEFAULT_LAT) ?? num(geo.latitude);
    lon = num(env.DEFAULT_LON) ?? num(geo.longitude);
    if (lat == null || lon == null) { lat = 50.08; lon = 14.42; } // Prague, last resort
    if (!place) place = (num(env.DEFAULT_LAT) != null ? env.DEFAULT_PLACE : geo.city) || env.DEFAULT_PLACE || "";
  }
  const imperial = (q.get("units") || env.UNITS || "") === "f";

  const user = await currentUser(req).catch((e) => { errors.push(`session: ${e.message}`); return null; });

  const [wx, name, markets, news, tasks, insp] = await Promise.all([
    settle(weather(lat, lon, imperial), errors, "weather"),
    place ? place : settle(placeName(lat, lon), errors, "place"),
    Promise.all(CONFIG.markets.slice(0, 2).map((m) => settle(market(m), errors, m.label).then((v) => v || { label: m.label, error: true }))),
    Promise.all(CONFIG.news.slice(0, 2).map((f) => settle(feed(f, CONFIG.newsItems), errors, f.name).then((v) => v || { name: f.name, items: [], error: true }))),
    user ? settle(googleTasks(user), errors, "tasks") : null,
    user ? settle(driveInspiration(user), errors, "drive") : null,
  ]);

  const tz = wx?.tz || geo.timezone || env.TZ_NAME || "Europe/Prague";
  const now = Date.now();

  const body = {
    v: 1,
    deploy: context.deploy?.id || process.env.DEPLOY_ID || "",
    // Google Analytics 4: GA_MEASUREMENT_ID turns it on; cookies only with GA_COOKIES=on.
    ga: /^G-[A-Z0-9]{4,}$/.test(env.GA_MEASUREMENT_ID || "") ? env.GA_MEASUREMENT_ID : null,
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
      name: n.name, error: !!n.error,
      items: n.items.map((i) => ({ title: i.title, ageMin: i.time ? Math.max(0, Math.round((now - i.time) / 60000)) : null })),
    })),
    // Signed in: personal cards. Signed out: the public dashboard.
    auth: { enabled: authEnabled(), name: user ? user.name : null, ...(authEnabled() ? {} : { missing: authMissing() }) },
    tasks: user
      ? (tasks
        ? { multiList: tasks.multiList, items: tasks.items.map((t) => ({ title: t.title, list: t.list, ...dueLabel(t.due, tz) })) }
        : { error: true, reason: notAllowed(user, "tasks.readonly", "Google Tasks") || reasonOf(errors, "tasks"), items: [] })
      : null,
    inspiration: user
      ? (insp
        ? { folder: insp.folder, folderName: INSPIRATION_FOLDER, items: insp.items }
        : { error: true, reason: notAllowed(user, "drive.readonly", "Google Drive") || reasonOf(errors, "drive"), items: [] })
      : null,
    errors,
  };

  return new Response(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
};

export const config = { path: "/api/dashboard" };
