// GET /api/market?key=BTC-USD&range=24h
// One range of one market tile. The dashboard request brings the chosen range; the page asks for the other one here.

import { CONFIG } from "../../lib/config.mjs";
import { market, marketKey, validRange } from "../../lib/markets.mjs";

const json = (body, status, cache) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache } });

export default async (req) => {
  const q = new URL(req.url).searchParams, range = q.get("range");
  const m = CONFIG.markets.slice(0, 2).find((x) => marketKey(x) === q.get("key"));
  if (!m || !validRange(range)) return json({ error: "Unknown market or range" }, 400, "no-store");
  try {
    const v = await market(m, range);
    if (!v.view) throw new Error(v.reason || "no line");
    delete v.reason;
    return json(v, 200, "no-store");
  } catch (e) {
    console.log("market error:", m.label, range, e.message);
    return json({ error: "Not available" }, 502, "no-store");
  }
};

export const config = { path: "/api/market" };
