// Photos from Unsplash: one per topic per day, the same for everyone.
// Unsplash wants its own image addresses used, so only the choice and the credit are kept
// here: public/photos/<date>/<topic>. The access key never leaves the server.

import { store } from "../store.mjs";
import { cached } from "../sources.mjs";

// topics: Unsplash's own topics. query: a search, where there is no such topic.
export const TOPICS = {
  mix: { label: "Mix", topics: ["nature", "architecture-interior", "travel"] },
  nature: { label: "Nature", topics: ["nature"] },
  architecture: { label: "Architecture", topics: ["architecture-interior"] },
  travel: { label: "Travel", topics: ["travel"] },
  minimal: { label: "Minimal", query: "minimal" },
  bw: { label: "Black & white", query: "black and white", grey: true },
};

const REFERRAL = "utm_source=ahoyboard&utm_medium=referral";
const RETRY = 10 * 60e3;

async function api(url) {
  const res = await fetch(url.startsWith("https://") ? url : `https://api.unsplash.com${url}`, {
    headers: { Authorization: `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}`, "Accept-Version": "v1" },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw Object.assign(new Error(`Unsplash answered ${res.status}`), { status: res.status });
  return res.json();
}

const topicId = (slug) => cached(`topic:${slug}`, 24 * 3600e3, async () => {
  const s = store("public"), key = `topics/${slug}`, saved = await s.get(key);
  if (saved) return saved;
  const { id } = await api(`/topics/${slug}`);
  await s.set(key, id);
  return id;
});

// Words in a photo's description that mean text, logos, ads or a close-up of a person.
const AVOID = /\b(text|words?|letter(s|ing)?|typography|quote|sign(s|age)?|logos?|brand(ed|ing)?|billboard|advert\w*|poster|banner|mockup|template|screenshot|portrait|selfie|headshot|faces?|close[- ]?up of (a|an|the) (\w+ )?(wom[ae]n|m[ae]n|person|girl|boy|child|baby))\b/i;
const words = (p) => [p.description, p.alt_description, ...(p.tags || []).map((t) => t.title)].filter(Boolean).join(" ");
function isGrey(hex) {
  const c = [1, 3, 5].map((i) => parseInt((hex || "#ff0000").slice(i, i + 2), 16));
  return Math.max(...c) - Math.min(...c) <= 16;
}

// The best photo of a list. The tile is about square, so very wide or tall ones lose too much.
export function choose(list, topic, seen = []) {
  let left = list.filter((p) => p.urls && p.urls.raw && p.user && p.links && !p.sponsorship && !p.premium && !p.plus);
  const tests = [
    (p) => !AVOID.test(words(p)),
    (p) => !TOPICS[topic].grey || isGrey(p.color),
    (p) => !seen.includes(p.id),
    (p) => p.width / p.height > 0.6 && p.width / p.height < 1.7,
  ];
  // Text and faces are never allowed; the other rules give way when nothing would be left.
  left = left.filter(tests[0]);
  for (const t of tests.slice(1)) { const next = left.filter(t); if (next.length) left = next; }
  return left.sort((a, b) => (b.likes || 0) - (a.likes || 0))[0] || null;
}

async function fetchPhoto(topic, seen) {
  const t = TOPICS[topic], q = new URLSearchParams({ count: "30", content_filter: "high" });
  if (t.query) q.set("query", t.query);
  else q.set("topics", (await Promise.all(t.topics.map(topicId))).join(","));
  const p = choose(await api(`/photos/random?${q}`), topic, seen);
  if (!p) throw new Error("no suitable photo");
  // Unsplash asks to be told when a photo is put to use.
  api(p.links.download_location).catch((e) => console.log("unsplash download:", e.message));
  const link = (u) => u + (u.includes("?") ? "&" : "?") + REFERRAL;
  return {
    id: p.id,
    // The rest of the address (ixid) has to stay as Unsplash sent it.
    src: `${p.urls.raw}${p.urls.raw.includes("?") ? "&" : "?"}w=1000&h=1000&fit=crop&crop=entropy&q=80&fm=jpg`,
    alt: p.alt_description || p.description || "Photo",
    color: /^#[0-9a-f]{6}$/i.test(p.color || "") ? p.color : "",
    by: p.user.name || p.user.username, byUrl: link(p.user.links.html),
    via: "Unsplash", viaUrl: link("https://unsplash.com/"),
  };
}

const failed = new Map(); // topic -> when, so an outage isn't hammered

// The photo of a date (YYYY-MM-DD) and topic. Fetched by whoever is first, then the same for all.
export function photoOf(date, topic) {
  return cached(`photo:${date}:${topic}`, 3600e3, async () => {
    const s = store("public"), key = `photos/${date}/${topic}`;
    const saved = await s.get(key, { type: "json" });
    if (saved) return saved;
    if (!process.env.UNSPLASH_ACCESS_KEY) throw new Error("UNSPLASH_ACCESS_KEY is not set");
    if (Date.now() - (failed.get(topic) || 0) < RETRY) throw new Error("Unsplash failed a moment ago");
    try {
      const seen = (await s.get(`photos/seen/${topic}`, { type: "json" })) || [];
      const photo = await fetchPhoto(topic, seen);
      const first = await s.get(key, { type: "json" }); // someone else was faster
      if (first) return first;
      await s.setJSON(key, photo);
      await s.setJSON(`photos/seen/${topic}`, [photo.id, ...seen].slice(0, 90));
      await s.setJSON(`photos/last/${topic}`, photo);
      return photo;
    } catch (e) { failed.set(topic, Date.now()); throw e; }
  });
}

const tile = (p) => ({ source: "photos", label: "Photo", fit: "cover", rotate: false, items: [p] });

export const photos = {
  async load({ date, settings }) { return tile(await photoOf(date, settings.topic)); },
  async last({ settings }) {
    const p = await store("public").get(`photos/last/${settings.topic}`, { type: "json" });
    return p && tile(p);
  },
};

// For the daily job: today and tomorrow, so the photo is ready before midnight anywhere.
export async function preparePhotos(now = Date.now()) {
  if (!process.env.UNSPLASH_ACCESS_KEY) return;
  for (const day of [0, 1]) {
    const date = new Date(now + day * 864e5).toISOString().slice(0, 10);
    for (const topic of Object.keys(TOPICS)) await photoOf(date, topic).catch((e) => console.log(`photo ${topic}:`, e.message));
  }
}

export function resetPhotos() { failed.clear(); }
