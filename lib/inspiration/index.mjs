// What the Inspiration tile shows.
//
// Every source has load({ user, settings, date }) and returns a tile, or throws when it can't:
//   { source, label, fit: "cover" | "contain", rotate, prefix, items: [{ src, title, alt, color, by, byUrl, via, viaUrl }] }
// A public source can also have last(): the last tile that worked. To add a source, write one
// like these, add it to SOURCES, and to ORDER where it should step in for the others.

import { photos } from "./photos.mjs";
import { design, designSynced } from "./design.mjs";
import { mine } from "./mine.mjs";
import { bundled } from "./bundled.mjs";

const SOURCES = { photos, design, mine };
const ORDER = {
  mine: ["mine", "design", "photos"],
  design: ["design", "photos"],
  photos: ["photos", "design"],
};

// { tile, backup }. backup: what the page shows if the tile's image won't load in that browser.
export async function inspiration(ctx) {
  const tiles = [], tried = {};
  for (const name of ORDER[ctx.settings.source]) {
    if (name === "mine" && !ctx.user) continue;
    // Without a Drive collection, someone who chose Photos gets a photo that comes with the site.
    if (name === "design" && ctx.settings.source === "photos" && !(await designSynced())) continue;
    try { tiles.push(await SOURCES[name].load(ctx)); }
    catch (e) { tried[name] = e; console.log(`inspiration ${name}:`, e.message); }
  }
  if (!tiles.length || (tiles.length === 1 && tiles[0].source === "mine")) {
    const last = await photos.last(ctx).catch(() => null);
    if (last) tiles.push(last);
  }
  tiles.push(bundled(ctx.date));
  return { tile: tiles[0], backup: tiles.slice(1), error: tried[ctx.settings.source] || null };
}
