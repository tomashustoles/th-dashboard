// npm test: what the Inspiration and Reminders tiles show in every situation, and who may see what.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { reset, world, blobs, calls, browser, ready, paired, later, image, photo, SCOPE } from "./fake.mjs";
import { syncDesign, parseCredit } from "../lib/inspiration/design.mjs";
import { choose, preparePhotos, TOPICS } from "../lib/inspiration/photos.mjs";
import { seal } from "../lib/store.mjs";
import { CONFIG } from "../lib/config.mjs";

beforeEach(reset);
const source = (d) => d.inspiration.tile.source;
const design = async (...ids) => { world.design = ids.map((id) => image(id, { md5Checksum: id, description: `${id} | Otl | https://example.com/${id}` })); await syncDesign(); };
const googleCalls = () => calls.filter((c) => /googleapis\.com/.test(c)).length;

// Someone who signed in before Drive and Tasks were separate, with one token for both.
async function oldUser(scopes = [SCOPE.drive, SCOPE.tasks]) {
  const b = browser();
  await b.signIn("anna");
  world.tokens.old = { sub: "anna", scopes };
  blobs.users.set("anna", { value: JSON.stringify({ email: "anna@example.com", name: "anna", rt: seal("old"), scope: `openid ${scopes.join(" ")}`, updated: 1 }) });
  return b;
}

// ---------- defaults ----------

test("logged out: Photos and news, no link and no settings", async () => {
  const b = browser(), d = await b.board();
  assert.equal(source(d), "photos");
  assert.equal(d.inspiration.link, null);
  assert.equal(d.tasks, null);
  assert.equal(d.news[1].name, "The New York Times");
  assert.equal((await b.open("/api/settings")).status, 401);
});

test("new user: Photos, Mix; signing in asks for name and email only", async () => {
  const b = browser();
  await b.signIn("anna");
  assert.equal(b.asked.get("scope"), "openid email profile");
  const s = await b.get("/api/settings"), d = await b.board();
  assert.deepEqual([s.source, s.topic, s.drive, s.tasks], ["photos", "mix", "none", "none"]);
  assert.equal(source(d), "photos");
  assert.equal(d.inspiration.link, null, "Photos is a choice, not a fallback");
  assert.deepEqual(d.tasks, { news: true, link: { service: "tasks", again: false } });
});

test("existing user with an Inspiration folder starts on My folder", async () => {
  const b = await oldUser(), d = await b.board();
  assert.equal(source(d), "mine");
  assert.equal(d.tasks.items[0].title, "Call mum");
  assert.equal((await b.get("/api/settings")).folder, "Inspiration");
});

test("existing user without that folder starts on Photos", async () => {
  world.folders = {};
  assert.equal(source(await (await oldUser()).board()), "photos");
});

test("existing user whose access expired gets their folder after reconnecting", async () => {
  const b = await oldUser();
  world.tokens = {};
  const d = await b.board();
  assert.equal(source(d), "design");
  assert.deepEqual(d.inspiration.link, { service: "drive", again: true });
  await b.connect("drive", "anna");
  assert.equal(source(await b.board()), "mine");
});

test("existing user: Drive not answering on the first visit doesn't change the choice", async () => {
  const b = await oldUser();
  world.status.drive = 500;
  assert.equal(source(await b.board()), "design");
  delete world.status.drive; later(1);
  assert.equal(source(await b.board()), "mine");
});

// ---------- fallbacks ----------

test("connecting asks for one permission and brings the content back", async () => {
  const b = browser();
  await b.signIn("anna");
  assert.equal(await b.connect("tasks", "anna"), "/?connect=tasks&result=ok");
  assert.equal(b.asked.get("scope"), `openid ${SCOPE.tasks}`);
  assert.equal((await b.board()).tasks.items.length, 1);
  assert.equal((await b.get("/api/settings")).drive, "none", "only one of the two is connected");
});

test("permission not ticked, or another Google account: nothing is connected", async () => {
  const b = browser();
  await b.signIn("anna");
  assert.equal(await b.connect("drive", "anna", []), "/?connect=drive&result=denied");
  assert.equal(await b.connect("drive", "bob"), "/?connect=drive&result=wrong");
  assert.equal((await b.get("/api/settings")).drive, "none");
});

for (const [name, breakIt] of [
  ["expired or revoked at Google", () => { world.tokens = {}; }],
  ["the API refuses the token", () => { for (const t of Object.values(world.tokens)) t.scopes = []; }],
]) {
  test(`access ${name}: fallback with Reconnect, no more calls, back after reconnecting`, async () => {
    const b = await ready();
    assert.equal(source(await b.board()), "mine");
    await design("one"); breakIt(); later(61);
    let d = await b.board();
    assert.equal(source(d), "design");
    assert.deepEqual(d.inspiration.link, { service: "drive", again: true });
    assert.deepEqual(d.tasks, { news: true, link: { service: "tasks", again: true } });
    const before = googleCalls();
    later(5); await b.board();
    assert.equal(googleCalls(), before, "Google is left alone");
    assert.equal((await b.get("/api/settings")).source, "mine", "the choice stays");
    await b.connect("drive", "anna");
    d = await b.board();
    assert.equal(source(d), "mine");
    assert.equal(d.tasks.news, true);
  });
}

test("access lost: the last content is not kept for the hour that temporary errors get", async () => {
  const b = await ready();
  await b.board();
  world.tokens = {}; world.status = {}; later(11);
  // The access token may still be cached; Google refuses it.
  assert.equal(source(await b.board()), "design");
});

test("temporary error: last content for up to an hour, then the fallback without a message", async () => {
  const b = await ready();
  await b.board();
  world.status = { drive: 503, tasks: 429 };
  later(50);
  let d = await b.board();
  assert.equal(source(d), "mine");
  assert.equal(d.tasks.items[0].title, "Call mum");
  later(11);
  d = await b.board();
  assert.equal(source(d), "design");
  assert.equal(d.inspiration.link, null);
  assert.deepEqual(d.tasks, { news: true, link: null });
  world.status = {};
  d = await b.board();
  assert.equal(source(d), "mine");
  assert.equal(d.tasks.items.length, 1);
});

test("a rate limit or a switched-off API is not missing permission", async () => {
  const b = await ready();
  world.status = { tasks: 403, drive: 403 };
  later(61);
  const d = await b.board();
  assert.deepEqual(d.tasks, { news: true, link: null });
  assert.equal(d.inspiration.link, null);
  assert.equal((await b.get("/api/settings")).tasks, "ok");
});

test("an empty folder and an empty list are not errors", async () => {
  const b = await ready();
  world.files = []; world.tasks.anna = []; later(61);
  const d = await b.board();
  assert.equal(source(d), "mine");
  assert.deepEqual(d.inspiration.tile.items, []);
  assert.deepEqual(d.tasks.items, []);
});

test("dismissing hides the link until the next time access is lost", async () => {
  const b = browser();
  await b.signIn("anna");
  await b.post("/api/settings", { dismiss: { tasks: true } });
  assert.equal((await b.board()).tasks.link, null);
  await b.connect("tasks", "anna");
  world.tokens = {}; later(61);
  assert.equal((await b.board()).tasks.link.again, true);
});

test("no raw error reaches the page", async () => {
  const b = await ready();
  world.status = { drive: 500, tasks: 500 }; world.nytDown = world.guardianDown = world.unsplashDown = true;
  later(61);
  assert.doesNotMatch(JSON.stringify(await b.board()), /answered|try later|unavailable|"errors"|Error:/i);
});

// ---------- news ----------

test("the news in the Reminders slot never repeats The Guardian tile", async () => {
  const [a, b] = (await browser().board()).news;
  assert.deepEqual(a.items.map((i) => i.title), ["Shared story", "Guardian two"]);
  assert.deepEqual(b.items.map((i) => i.title), ["Times two", "Times three"]);
});

test("news unavailable: last loaded headlines, else the next ones of the other feed", async () => {
  world.news.guardian = Array.from({ length: 10 }, (_, i) => `G${i}`);
  world.nytDown = true;
  let n = (await browser().board()).news[1];
  assert.equal(n.name, "The Guardian");
  assert.equal(n.items[0].title, `G${CONFIG.newsItems}`);
  world.nytDown = false; later(11); await browser().board();
  world.nytDown = world.guardianDown = true; later(600);
  n = (await browser().board()).news;
  assert.equal(n[0].items[0].title, "G0");
  assert.equal(n[1].items[0].title, "Shared Story!");
});

// ---------- photos ----------

test("photos: one per topic per day, for everyone, with one request", async () => {
  await preparePhotos();
  const random = () => calls.filter((c) => c.includes("/photos/random")).length;
  assert.equal(random(), Object.keys(TOPICS).length * 2);
  const a = await browser().board(), b = await browser().board();
  assert.equal(a.inspiration.tile.items[0].src, b.inspiration.tile.items[0].src);
  later(30); await preparePhotos();
  assert.equal(random(), Object.keys(TOPICS).length * 2);
});

test("every topic can be chosen and is asked for; photos are credited and tracked", async () => {
  const b = browser();
  await b.signIn("anna");
  for (const topic of Object.keys(TOPICS)) {
    assert.equal((await b.post("/api/settings", { topic })).status, 200);
    const it = (await b.board()).inspiration.tile.items[0];
    assert.match(it.src, /^https:\/\/images\.unsplash\.com\/.*ixid=abc&/);
    assert.match(it.byUrl, /unsplash\.com\/@ann\?utm_source=ahoyboard&utm_medium=referral/);
    assert.match(it.viaUrl, /unsplash\.com\/\?utm_source/);
  }
  const asked = calls.filter((c) => c.includes("/photos/random"));
  assert.ok(asked.every((c) => c.includes("content_filter=high")));
  assert.equal(calls.filter((c) => c.includes("/download")).length, asked.length);
});

test("photos with text, logos or a face are skipped", () => {
  const list = [photo("a", { alt_description: "a neon sign", likes: 99 }), photo("b", { alt_description: "portrait of a man", likes: 98 }), photo("c", { sponsorship: {}, likes: 97 }), photo("d")];
  assert.equal(choose(list, "mix").id, "d");
  assert.equal(choose(list.slice(0, 3), "mix"), null);
  assert.equal(choose([photo("x", { likes: 50 }), photo("y", { color: "#404040" })], "bw").id, "y");
});

test("Unsplash unavailable: Design inspiration, else the last photo, else a bundled one; no hammering", async () => {
  world.unsplashDown = true;
  let d = await browser().board();
  assert.match(d.inspiration.tile.items[0].src, /^fallback\//);
  assert.ok(fs.existsSync(new URL(`../public/${d.inspiration.tile.items[0].src}`, import.meta.url)));
  const n = calls.filter((c) => c.includes("unsplash")).length;
  later(5); await browser().board();
  assert.equal(calls.filter((c) => c.includes("unsplash")).length, n);
  world.unsplashDown = false; later(10);
  const good = (await browser().board()).inspiration.tile.items[0].src;
  world.unsplashDown = true; later(24 * 60);
  d = await browser().board();
  assert.equal(d.inspiration.tile.items[0].src, good);
  await design("one"); later(1);
  assert.equal(source(await browser().board()), "design");
});

test("the day changes at midnight where the person is", async () => {
  world.now = Date.UTC(2026, 11, 28, 23, 30);
  const src = async (tz) => { world.tz = tz; return (await browser().board()).inspiration.tile.items[0].src; };
  const prague = await src("Europe/Prague"), london = await src("Europe/London");
  assert.notEqual(prague, london, "already tomorrow in Prague");
  later(31);
  assert.equal(await src("Europe/London"), prague);
});

// ---------- design inspiration ----------

test("design: synced copies, one a day, no repeats until all were shown", async () => {
  await design("a", "b", "c");
  const b = browser();
  await b.signIn("anna");
  await b.post("/api/settings", { source: "design" });
  const seen = [];
  for (let i = 0; i < 6; i++) { const t = (await b.board()).inspiration.tile; seen.push(t.items[0].title); later(24 * 60); }
  assert.equal(new Set(seen.slice(0, 3)).size, 3);
  assert.equal(new Set(seen.slice(3)).size, 3);
  assert.notEqual(seen[2], seen[3]);
  const tile = (await b.board()).inspiration.tile, img = await browser().open("/" + tile.items[0].src);
  assert.equal(img.status, 200);
  assert.match(img.headers.get("cache-control"), /public/);
  assert.match(tile.items[0].byUrl, /^https:\/\/example\.com/);
  assert.doesNotMatch(JSON.stringify(tile), /design-folder|robot|thumbs/);
});

test("design: removed images go away, a failed sync keeps the old ones, without them the originals show", async () => {
  await design("a", "b");
  world.status.design = 500;
  await assert.rejects(syncDesign());
  assert.equal(blobs["design-images"].size, 2);
  delete world.status.design;
  await design("b"); assert.equal(blobs["design-images"].size, 1);
  const b = browser();
  await b.signIn("anna");
  assert.match((await b.get("/api/settings")).previews.design, /^api\/design-image/);
  await design();
  assert.match((await b.get("/api/settings")).previews.design, /^inspiration\//);
});

test("design: the original images, all of them, without any setup", async () => {
  const b = browser();
  await b.signIn("anna");
  const s = await (await b.post("/api/settings", { source: "design" })).json();
  assert.equal(s.source, "design");
  const { tile } = (await b.board()).inspiration;
  assert.deepEqual([tile.source, tile.rotate, tile.fit], ["design", true, "cover"]);
  const files = fs.readdirSync(new URL("../public/inspiration/", import.meta.url));
  assert.deepEqual(tile.items.map((i) => i.src).sort(), files.sort(), "every file is listed, every listed file exists");
  assert.ok(tile.items.every((i) => i.title && i.by));
  assert.ok(files.includes(s.previews.design.replace("inspiration/", "")));
});

test("settings: a picture for Photos without Unsplash, and a hint for a folder without images", async () => {
  world.unsplashDown = true;
  const b = await ready();
  let s = await b.get("/api/settings");
  assert.match(s.previews.photos, /^fallback\//);
  assert.equal(s.folderEmpty, false);
  world.files = []; later(61);
  s = await b.get("/api/settings");
  assert.equal(s.folderEmpty, true);
  assert.equal(s.previews.mine, null);
});

test("design credits: every part is optional", () => {
  assert.deepEqual(parseCredit("Poster | Otl Aicher | https://a.b/c"), { title: "Poster", author: "Otl Aicher", url: "https://a.b/c" });
  assert.deepEqual(parseCredit("Poster\nhttps://a.b/c"), { title: "Poster", author: "", url: "https://a.b/c" });
  assert.deepEqual(parseCredit("Poster | javascript:alert(1)").url, "");
  assert.deepEqual(parseCredit(undefined), { title: "", author: "", url: "" });
});

// ---------- settings ----------

test("My folder needs a connection and a folder first; the old source stays until then", async () => {
  const b = browser();
  await b.signIn("anna");
  assert.equal((await b.post("/api/settings", { source: "mine" })).status, 400);
  await b.connect("drive", "anna");
  assert.equal(source(await b.board()), "photos");
  assert.deepEqual((await b.get("/api/drive-folders")).folders, [{ id: "folder-a", name: "Inspiration" }]);
  const s = await (await b.post("/api/settings", { folder: "folder-a", source: "mine" })).json();
  assert.deepEqual([s.source, s.folder], ["mine", "Inspiration"]);
  assert.equal(source(await b.board()), "mine");
});

test("nonsense is refused, and a failed save changes nothing", async () => {
  const b = await ready();
  for (const bad of [{ source: "x" }, { topic: "constructor" }, { folder: "nope-nope" }, { folder: 5 }]) assert.equal((await b.post("/api/settings", bad)).status, 400);
  world.failWrites = "settings";
  assert.equal((await b.post("/api/settings", { source: "photos" })).status, 500);
  world.failWrites = null;
  assert.equal((await b.get("/api/settings")).source, "mine");
});

test("disconnecting removes the access and the kept content, and leaves the other service alone", async () => {
  const b = await ready();
  await b.board();
  await b.post("/api/disconnect", { service: "drive" });
  assert.doesNotMatch(blobs.connections.get("anna/drive").value, /"rt"/);
  assert.equal(blobs.recent.has("anna/drive"), false);
  assert.equal(world.revoked.length, 0, "revoking would cut Tasks off too");
  const d = await b.board();
  assert.equal(source(d), "design");
  assert.equal(d.tasks.items.length, 1);
  await b.post("/api/disconnect", { service: "tasks" });
  assert.equal(world.revoked.length, 1);
});

test("disconnecting with an old shared token removes that token", async () => {
  const b = await oldUser();
  await b.board();
  await b.post("/api/disconnect", { service: "drive" });
  assert.doesNotMatch(blobs.users.get("anna").value, /"rt"/);
  assert.deepEqual(world.revoked, ["old"]);
  const s = await b.get("/api/settings");
  assert.deepEqual([s.drive, s.tasks], ["off", "expired"]);
});

// ---------- paired devices and privacy ----------

test("paired device: same content, no links, no settings", async () => {
  const b = await ready(), p = await paired(b);
  let d = await p.board();
  assert.equal(d.auth.paired, true);
  assert.equal(source(d), "mine");
  for (const [path, json] of [["/api/settings", { source: "photos" }], ["/api/disconnect", { service: "drive" }]]) assert.equal((await p.post(path, json)).status, 403);
  assert.equal((await p.open("/api/settings")).status, 403);
  assert.equal((await p.open("/api/drive-folders")).status, 403);
  assert.equal((await p.open("/api/auth/connect?service=drive")).headers.get("location"), "/");
  world.tokens = {}; later(61);
  d = await p.board();
  assert.equal(source(d), "design");
  assert.equal(d.inspiration.link, null);
  assert.equal(d.tasks.link, null);
});

test("nobody gets another person's images, folders or tasks", async () => {
  const a = await ready("anna"), b = await ready("bob", "folder-b");
  assert.equal((await a.open("/api/insp-image?id=image-aaaa-1")).status, 200);
  assert.equal((await a.open("/api/insp-image?id=image-bbbb-1")).status, 404);
  assert.equal((await browser().open("/api/insp-image?id=image-aaaa-1")).status, 401);
  assert.equal((await a.post("/api/settings", { folder: "folder-b" })).status, 400);
  assert.deepEqual((await b.board()).tasks.items.map((i) => i.title), ["Bob's secret"]);
  assert.doesNotMatch(JSON.stringify(await a.board()), /Bob|bbbb/);
  assert.doesNotMatch(JSON.stringify(await browser().board()), /Bob|Call mum|aaaa|bbbb/);
});

test("private images stay out of every cache, and only the chosen folder is open", async () => {
  const a = await ready();
  assert.equal((await a.open("/api/insp-image?id=image-aaaa-1")).headers.get("cache-control"), "private, no-store");
  world.folders["folder-c"] = { id: "folder-c", name: "Private", owner: "anna" };
  world.files.push(image("image-cccc-1", { parents: ["folder-c"] }));
  assert.equal((await a.open("/api/insp-image?id=image-cccc-1")).status, 404);
});

test("tokens and kept content are encrypted", async () => {
  const b = await ready();
  await b.board();
  const all = ["connections", "recent"].flatMap((n) => [...blobs[n].values()].map((v) => v.value)).join();
  assert.doesNotMatch(all, /rt-\d|Call mum|image-aaaa/);
});

test("signing out everywhere ends old sessions for good and drops the connections", async () => {
  const b = await ready(), p = await paired(b);
  await b.board(); later(1);
  await b.open("/api/auth/logout?all=1");
  assert.equal((await p.board()).auth.name, null);
  later(1); await b.signIn("anna");
  assert.equal((await p.board()).auth.name, null, "a new sign-in doesn't wake the old device");
  assert.deepEqual((await b.board()).tasks.link, { service: "tasks", again: true });
  assert.equal((await b.get("/api/settings")).source, "mine");
});

// ---------- chart ranges ----------

test("chart range: saved to the account next to the other settings, 12 months by default", async () => {
  const b = await ready("anna");
  assert.equal((await b.post("/api/settings", { ranges: { "BTC-USD": "24h" } })).status, 200);
  assert.equal((await b.post("/api/settings", { ranges: { "^GSPC": "12m" } })).status, 200);
  assert.equal((await b.post("/api/settings", { topic: "nature" })).status, 200);
  const s = JSON.parse(blobs.settings.get("anna").value);
  assert.deepEqual(s.ranges, { "BTC-USD": "24h", "^GSPC": "12m" });
  assert.equal(s.topic, "nature");
});

test("chart range: nonsense is refused, and a paired device can't change it", async () => {
  const b = await ready("anna");
  for (const ranges of [{ "BTC-USD": "5y" }, { DOGE: "24h" }]) assert.equal((await b.post("/api/settings", { ranges })).status, 400);
  const d = await paired(b);
  assert.equal((await d.post("/api/settings", { ranges: { "BTC-USD": "24h" } })).status, 403);
});

test("chart range: the dashboard sends the account's, or the browser's when signed out", async () => {
  const b = await ready("anna"), d = await paired(b), out = browser(), day = 86400, now = world.now / 1000;
  world.coinbase = (u) => {
    if (u.pathname.endsWith("/ticker")) return { price: "110", time: new Date(world.now).toISOString() };
    const step = +u.searchParams.get("granularity"), from = step === day ? Date.parse(u.searchParams.get("start")) / 1000 : now - day;
    return Array.from({ length: step === day ? 250 : 96 }, (_, i) => [from + i * step, 90, 120, 100, 105, 1]);
  };
  await b.post("/api/settings", { ranges: { "BTC-USD": "24h" } });
  for (const who of [b, d]) {
    const m = (await who.get("/api/dashboard?ranges=BTC-USD:12m")).markets[0];
    assert.equal(m.range, "24h");
    assert.ok(m.view.p.length > 90);
  }
  assert.equal((await d.board()).auth.paired, true);
  assert.equal((await out.board()).markets[0].range, "12m");
  assert.equal((await out.get("/api/dashboard?ranges=BTC-USD:24h")).markets[0].range, "24h");
});
