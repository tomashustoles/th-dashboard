// The two news cards. The second one shares its place with Reminders, and never repeats
// a headline from the first.

import crypto from "node:crypto";
import { CONFIG } from "./config.mjs";
import { cached, feed } from "./sources.mjs";
import { store } from "./store.mjs";

const FETCH = 24; // enough to skip the repeats
const keyOf = (f) => `news/${crypto.createHash("sha256").update(f.url).digest("hex").slice(0, 16)}`;

// The feed, or its last loaded headlines when it doesn't answer.
async function headlines(f) {
  try {
    return await cached(`headlines:${f.url}`, 10 * 60e3, async () => {
      const { items } = await feed(f, FETCH);
      if (!items.length) throw new Error("no headlines");
      await store("public").setJSON(keyOf(f), items).catch((e) => console.log("save news:", e.message));
      return items;
    });
  } catch (e) {
    console.log(`news ${f.name}:`, e.message);
    return (await store("public").get(keyOf(f), { type: "json" }).catch(() => null)) || [];
  }
}

const plain = (title) => title.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export async function newsCards() {
  const [a, b] = CONFIG.news;
  const [first, second] = await Promise.all([a, b || a].map(headlines));
  const top = first.slice(0, CONFIG.newsItems), shown = new Set(top.map((i) => plain(i.title)));
  const next = (list) => list.filter((i) => !shown.has(plain(i.title))).slice(0, CONFIG.newsItems);
  let other = { name: (b || a).name, items: next(second) };
  if (!other.items.length) other = { name: a.name, items: next(first) };
  return [{ name: a.name, items: top }, other];
}
