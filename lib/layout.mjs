// Which tiles a person sees and in what order, saved with their settings (see settings.mjs):
//   { v: 1, markets: [ids], bottom: [ids], hidden: [ids] }
// Order and visibility are separate, so a hidden tile keeps its place. The page has the same
// groups in public/layout.js, with the rules for moving and sizing tiles.

import { CONFIG } from "./config.mjs";
import { marketKey } from "./markets.mjs";
import { store } from "./store.mjs";

const VERSION = 1;
const ORDERED = ["markets", "bottom"];

// tiles: the tiles the product has, by group. Tests bring their own.
const TILES = { markets: CONFIG.markets.slice(0, 2).map(marketKey), bottom: ["calendar", "inspiration", "news", "reminders"] };
export const defaultLayout = (tiles = TILES) => ({ v: VERSION, markets: [...tiles.markets], bottom: [...tiles.bottom], hidden: [] });

// A layout that is safe to use, or null: then the default applies. Tiles it doesn't
// mention are newer than it, so they start out hidden.
export function cleanLayout(raw, tiles = TILES) {
  if (!raw || typeof raw !== "object" || raw.v !== VERSION) return null;
  const list = (ids, known) => Array.isArray(ids) && new Set(ids).size === ids.length && ids.every((id) => known.includes(id));
  if (!ORDERED.every((g) => list(raw[g], tiles[g])) || !list(raw.hidden, ["weather", ...tiles.markets, ...tiles.bottom])) return null;
  const out = { v: VERSION }, added = [];
  for (const g of ORDERED) {
    const fresh = tiles[g].filter((id) => !raw[g].includes(id));
    out[g] = [...raw[g], ...fresh];
    added.push(...fresh);
  }
  out.hidden = [...new Set([...raw.hidden, ...added])];
  return out;
}

// What gets saved. Null for the default, so those people also get tomorrow's default.
export function layoutToSave(raw) {
  const l = cleanLayout(raw);
  if (!l) return { ok: false };
  const d = defaultLayout();
  return { ok: true, layout: !l.hidden.length && ORDERED.every((g) => l[g].join() === d[g].join()) ? null : l };
}

// For the page: { base: the default, saved: this person's own or null }.
export const layoutFor = (settings) => ({ base: defaultLayout(), saved: cleanLayout(settings?.layout) });
export const getLayout = async (user) => layoutFor(await store("settings").get(user.uid, { type: "json" }));
