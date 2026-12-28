// Design: the site owner's own collection, the same for everyone.
//
// Out of the box it is the set in originals.mjs: all of them, one every 10 minutes.
//
// Once there are images in a Google Drive collection, those take over, one a day. It lives in one Google Drive folder (DESIGN_FOLDER_ID) that is shared, view only, with a
// service account (GOOGLE_SERVICE_ACCOUNT). The scheduled job copies resized images to
// Netlify Blobs; visitors only ever get those copies, never the folder.
//
//   public/design/index   [{ key, title, author, url }]
//   public/design/days    { days: { <date>: key }, cycle: [keys shown in this round] }
//   design-images/<key>   the resized image

import crypto from "node:crypto";
import { store } from "../store.mjs";
import { cached, forget } from "../sources.mjs";
import { listImages, thumbnail } from "../google.mjs";
import { ORIGINALS } from "./originals.mjs";

const BUDGET = 18e3; // ms per run: scheduled functions stop at 30 seconds

// GOOGLE_SERVICE_ACCOUNT: the JSON key file, as is or in base64.
function account() {
  const raw = (process.env.GOOGLE_SERVICE_ACCOUNT || "").trim();
  if (!raw) return null;
  return JSON.parse(raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8"));
}

async function serviceToken(a) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const head = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: a.client_email, scope: "https://www.googleapis.com/auth/drive.readonly",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  })}`;
  const assertion = `${head}.${crypto.sign("RSA-SHA256", Buffer.from(head), a.private_key).toString("base64url")}`;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!res.ok) throw new Error(`service account: ${res.status}`);
  return (await res.json()).access_token;
}

// The Description of the file in Drive: "Title | Author | https://source", each part optional,
// separated by | or new lines.
export function parseCredit(text) {
  const parts = String(text || "").split(/[|\n]/).map((s) => s.trim());
  const url = parts.find((p) => /^https?:\/\/\S+$/i.test(p)) || "";
  const [title = "", author = ""] = parts.filter((p) => p !== url);
  return { title: title.slice(0, 120), author: author.slice(0, 120), url };
}

// Bring the copies in line with the folder. New images that don't fit in one run come with the next.
export async function syncDesign() {
  const folder = process.env.DESIGN_FOLDER_ID, a = account();
  if (!folder || !a) return;
  const end = Date.now() + BUDGET;
  const token = await serviceToken(a);
  const files = await listImages(token, folder, "id,description,md5Checksum,thumbnailLink");
  const s = store("public"), images = store("design-images");
  const old = new Set(((await s.get("design/index", { type: "json" })) || []).map((i) => i.key));

  const index = [];
  const queue = files.map((f, at) => ({ f, at, key: crypto.createHash("sha256").update(`${f.id}:${f.md5Checksum || ""}`).digest("hex").slice(0, 32) }));
  const done = (q) => { index[q.at] = { key: q.key, ...parseCredit(q.f.description) }; };
  const fresh = queue.filter((q) => (old.has(q.key) ? done(q) : q.f.thumbnailLink));
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (fresh.length && Date.now() < end) {
      const q = fresh.shift();
      try {
        const res = await thumbnail(token, q.f.thumbnailLink, 1200);
        await images.set(q.key, await res.arrayBuffer(), { metadata: { type: res.headers.get("content-type") || "image/jpeg" } });
        done(q);
      } catch (e) { console.log("design image:", e.message); }
    }
  }));

  const list = index.filter(Boolean), keep = new Set(list.map((i) => i.key));
  await s.setJSON("design/index", list);
  forget("design");
  for (const key of old) if (!keep.has(key)) await images.delete(key);
}

const index = () => cached("design", 5 * 60e3, async () => (await store("public").get("design/index", { type: "json" })) || []);
// Is there a Drive collection? If not, or if it can't be read, the originals are shown.
export const designSynced = async () => (await index().catch(() => [])).length > 0;

// One image per date. A new round starts only when every image has been shown.
export async function designOf(date) {
  const list = await index();
  if (!list.length) throw new Error("the collection is empty");
  const s = store("public"), find = (key) => list.find((i) => i.key === key);
  const state = (await s.get("design/days", { type: "json" })) || { days: {}, cycle: [] };
  if (find(state.days[date])) return find(state.days[date]);

  let left = list.filter((i) => !state.cycle.includes(i.key));
  if (!left.length) {
    const last = state.cycle[state.cycle.length - 1];
    state.cycle = [];
    left = list.length > 1 ? list.filter((i) => i.key !== last) : list;
  }
  // Shuffled by date, so two servers that are asked at the same moment choose the same one.
  const rank = (i) => crypto.createHash("sha256").update(date + i.key).digest("hex");
  const pick = left.reduce((a, b) => (rank(a) < rank(b) ? a : b));
  state.cycle.push(pick.key);
  state.days[date] = pick.key;
  for (const d of Object.keys(state.days).sort().slice(0, -7)) delete state.days[d];
  await s.setJSON("design/days", state);
  return pick;
}

// For the picture in Settings.
export async function designPreview(date) {
  if (await designSynced()) return `api/design-image?k=${(await designOf(date)).key}`;
  return `inspiration/${ORIGINALS[Math.floor(Date.parse(date) / 864e5) % ORIGINALS.length][0]}.jpg`;
}

const originals = () => ({
  source: "design", label: "Inspiration", fit: "cover", rotate: true, prefix: "inspiration/",
  items: ORIGINALS.map(([file, title, by]) => ({ src: `${file}.jpg`, title, by })),
});

export const design = {
  async load({ date }) {
    if (!(await designSynced())) return originals();
    const i = await designOf(date);
    return {
      source: "design", label: "Inspiration", fit: "contain", rotate: false,
      items: [{ src: `api/design-image?k=${i.key}`, title: i.title, alt: i.title || "Design inspiration", by: i.author, byUrl: i.url }],
    };
  },
};
