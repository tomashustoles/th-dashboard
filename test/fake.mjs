// Stand-ins for Netlify Blobs, Google, Unsplash, the news feeds and the weather.
// Tests change `world` to play each situation, then call the real functions.
import crypto from "node:crypto";
import { useStores } from "../lib/store.mjs";
import { forget } from "../lib/sources.mjs";
import { resetPhotos } from "../lib/inspiration/photos.mjs";
import dashboard from "../netlify/functions/dashboard.mjs";
import auth from "../netlify/functions/auth.mjs";
import settings from "../netlify/functions/settings.mjs";
import inspImage from "../netlify/functions/insp-image.mjs";
import designImage from "../netlify/functions/design-image.mjs";

const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
Object.assign(process.env, {
  GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret", SESSION_SECRET: "test", UNSPLASH_ACCESS_KEY: "unsplash-key",
  DESIGN_FOLDER_ID: "design-folder", GOOGLE_SERVICE_ACCOUNT: JSON.stringify({ client_email: "robot@example.com", private_key: privateKey }),
});

export let world, blobs, calls;
const DRIVE = "https://www.googleapis.com/auth/drive.readonly", TASKS = "https://www.googleapis.com/auth/tasks.readonly";
export const SCOPE = { drive: DRIVE, tasks: TASKS };

function memoryStore(name) {
  const data = (blobs[name] ||= new Map());
  const as = (v, type) => (type === "json" ? JSON.parse(v) : type === "arrayBuffer" ? v : v);
  return {
    async get(k, o = {}) { if (world.blobsDown) throw new Error("blobs down"); return data.has(k) ? as(data.get(k).value, o.type) : null; },
    async getWithMetadata(k, o = {}) { return data.has(k) ? { data: as(data.get(k).value, o.type), metadata: data.get(k).metadata || {} } : null; },
    async set(k, value, o = {}) { data.set(k, { value, metadata: o.metadata }); },
    async setJSON(k, v) { if (world.failWrites === name) throw new Error("write failed"); data.set(k, { value: JSON.stringify(v) }); },
    async delete(k) { data.delete(k); },
  };
}

export const image = (id, extra) => ({ id, name: `${id}.jpg`, parents: ["folder-a"], thumbnailLink: `https://thumbs.google/${id}=s220`, ...extra });
export const photo = (id, extra) => ({
  id, width: 1200, height: 1000, likes: 5, color: "#336699", alt_description: "green hills at dawn",
  urls: { raw: `https://images.unsplash.com/${id}?ixid=abc` }, links: { download_location: `https://api.unsplash.com/photos/${id}/download?ixid=abc` },
  user: { name: "Ann", links: { html: "https://unsplash.com/@ann" } }, ...extra,
});

export function reset() {
  blobs = {}; calls = [];
  forget(); resetPhotos();
  useStores(memoryStore);
  world = {
    now: Date.UTC(2026, 11, 28, 12), tz: "Europe/Prague",
    // refresh token -> { sub, scopes }. status: what Google's APIs answer for a service.
    tokens: {}, codes: {}, status: {}, revoked: [],
    folders: { "folder-a": { id: "folder-a", name: "Inspiration", owner: "anna" }, "folder-b": { id: "folder-b", name: "Trips", owner: "bob" } },
    files: [image("image-aaaa-1"), image("image-aaaa-2"), image("image-bbbb-1", { parents: ["folder-b"] })],
    tasks: { anna: [{ title: "Call mum", due: "2026-12-28T00:00:00Z" }], bob: [{ title: "Bob's secret" }] },
    design: [], unsplash: () => [photo(`p${calls.filter((c) => c.includes("/photos/random")).length}`)],
    news: { guardian: ["Shared story", "Guardian two"], nyt: ["Shared Story!", "Times two", "Times three"] },
  };
}

const reply = (body, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const no = (status, message = "") => reply({ error: { code: status, message } }, status);
const rss = (titles) => `<rss>${titles.map((t) => `<item><title>${t}</title><pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate></item>`).join("")}</rss>`;

globalThis.fetch = async (input, init = {}) => {
  const u = new URL(input), q = u.searchParams, body = init.body instanceof URLSearchParams ? init.body : null;
  const bearer = String(new Headers(init.headers).get("authorization") || "").replace("Bearer ", "");
  calls.push(`${u.href}`);

  if (u.host === "oauth2.googleapis.com" && u.pathname === "/revoke") { world.revoked.push(body.get("token")); return reply({}); }
  if (u.host === "oauth2.googleapis.com") {
    if (world.tokenDown) return reply({ error: "internal_failure" }, 500);
    if (body.get("assertion")) return reply({ access_token: "robot", expires_in: 3600 });
    if (body.get("code")) {
      const { sub, scopes } = world.codes[body.get("code")], rt = `rt-${Object.keys(world.tokens).length}-${sub}`;
      world.tokens[rt] = { sub, scopes };
      const claims = Buffer.from(JSON.stringify({ sub, email: `${sub}@example.com`, given_name: sub })).toString("base64url");
      return reply({ id_token: `x.${claims}.x`, refresh_token: rt, scope: ["openid", ...scopes].join(" "), access_token: rt, expires_in: 3600 });
    }
    const rt = body.get("refresh_token");
    return world.tokens[rt] ? reply({ access_token: rt, expires_in: 3600 }) : reply({ error: "invalid_grant" }, 400);
  }
  const service = u.host === "tasks.googleapis.com" ? "tasks" : u.host === "www.googleapis.com" || u.host === "thumbs.google" ? "drive" : null;
  if (service) {
    const robot = bearer === "robot", who = world.tokens[bearer];
    if (!robot && world.status[service]) return no(world.status[service], "try later");
    if (robot && world.status.design) return no(world.status.design);
    if (!robot && !who) return no(401, "Invalid Credentials");
    if (!robot && !who.scopes.includes(SCOPE[service])) return no(403, "Request had insufficient authentication scopes.");
    const mine = (f) => robot || (f.parents || []).some((p) => world.folders[p]?.owner === who.sub);
    if (service === "tasks") return reply({ items: u.pathname.endsWith("/lists") ? [{ id: "l", title: "My tasks" }] : world.tasks[who.sub] });
    if (u.host === "thumbs.google") return new Response("jpeg", { headers: { "content-type": "image/jpeg" } });
    const id = decodeURIComponent(u.pathname.split("/files/")[1] || "");
    if (id) {
      const folder = world.folders[id], file = world.files.find((f) => f.id === id);
      if (folder && folder.owner === who.sub) return reply({ ...folder, mimeType: "application/vnd.google-apps.folder" });
      return file && mine(file) ? reply(file) : no(404);
    }
    const query = q.get("q"), parent = /^'([^']+)' in parents/.exec(query);
    if (!parent) return reply({ files: Object.values(world.folders).filter((f) => f.owner === who.sub && (!/name='/.test(query) || query.includes(`name='${f.name}'`))) });
    if (robot) return reply({ files: world.design });
    return reply({ files: world.files.filter((f) => f.parents.includes(parent[1]) && mine(f)) });
  }
  if (u.host === "api.unsplash.com") {
    if (world.unsplashDown) return no(503);
    if (u.pathname.startsWith("/topics/")) return reply({ id: `id-${u.pathname.split("/")[2]}` });
    return reply(u.pathname === "/photos/random" ? world.unsplash(q) : { url: "" });
  }
  if (u.host === "www.theguardian.com") return world.guardianDown ? no(500) : reply(rss(world.news.guardian));
  if (u.host === "rss.nytimes.com") return world.nytDown ? no(500) : reply(rss(world.news.nyt));
  if (u.host === "api.exchange.coinbase.com" && world.coinbase) return reply(world.coinbase(u));
  return no(503); // weather, markets, place names
};

const RealDate = Date;
globalThis.Date = class extends RealDate {
  constructor(...a) { super(...(a.length ? a : [world ? world.now : RealDate.now()])); }
  static now() { return world ? world.now : RealDate.now(); }
};
if (process.env.QUIET !== "0") console.log = () => {};

const ORIGIN = "https://ahoyboard.com";
const fns = [["/api/dashboard", dashboard], ["/api/insp-image", inspImage], ["/api/design-image", designImage], ["/api/settings", settings], ["/api/layout", settings], ["/api/drive-folders", settings], ["/api/disconnect", settings], ["/api/auth", auth], ["/api/pair", auth]];

// One browser: keeps its cookies like a real one.
export function browser() {
  const jar = new Map();
  const b = {
    jar,
    async open(path, { method = "GET", json, headers = {} } = {}) {
      const req = new Request(ORIGIN + path, {
        method, body: json ? JSON.stringify(json) : undefined,
        headers: { ...(json ? { "Content-Type": "application/json" } : {}), cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), ...headers },
      });
      const res = await fns.find(([p]) => path.startsWith(p))[1](req, { geo: { timezone: world.tz }, deploy: {} });
      for (const c of res.headers.getSetCookie()) {
        const [, k, v] = /^([^=]+)=([^;]*)/.exec(c);
        if (/Max-Age=0/.test(c)) jar.delete(k); else jar.set(k, v);
      }
      return res;
    },
    get: async (path) => (await b.open(path)).json(),
    post: (path, json) => b.open(path, { method: "POST", json }),
    board: () => b.get("/api/dashboard"),
    // Through Google and back. scopes: what the person ticks there. Returns where they land.
    async google(path, sub, scopes) {
      const to = new URL((await b.open(path)).headers.get("location"), ORIGIN);
      if (to.host !== "accounts.google.com") return to.href;
      const code = `code-${Object.keys(world.codes).length}`;
      world.codes[code] = { sub, scopes: scopes || to.searchParams.get("scope").split(" ").filter((s) => s.startsWith("https:")) };
      b.asked = to.searchParams;
      return (await b.open(`/api/auth/callback?code=${code}&state=${encodeURIComponent(to.searchParams.get("state"))}`)).headers.get("location");
    },
    signIn: (sub) => b.google("/api/auth/login", sub),
    connect: (service, sub, scopes) => b.google(`/api/auth/connect?service=${service}`, sub, scopes),
  };
  return b;
}

// A signed-in browser with both services connected and folder-a chosen.
export async function ready(sub = "anna", folder = "folder-a") {
  const b = browser();
  await b.signIn(sub);
  await b.connect("drive", sub); await b.connect("tasks", sub);
  await b.post("/api/settings", { folder, source: "mine" });
  return b;
}
export async function paired(from) {
  const { code } = await (await from.post("/api/pair", {})).json(), b = browser();
  await b.open(`/api/pair/claim?code=${code}`);
  return b;
}
export const later = (minutes) => { world.now += minutes * 60e3; forget(); };
