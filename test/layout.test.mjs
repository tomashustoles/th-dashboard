// npm test: which tiles are shown, where, and what happens to a layout that can't be trusted.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { world, blobs, reset, browser, ready, paired } from "./fake.mjs";
import { cleanLayout, defaultLayout } from "../lib/layout.mjs";

const window = {};
vm.runInContext(fs.readFileSync(new URL("../public/layout.js", import.meta.url), "utf8"), vm.createContext({ window }));
const L = window.AhoyLayout, base = L.BASE, plain = (v) => JSON.parse(JSON.stringify(v));
const BTC = "BTC-USD", SP = "^GSPC", BOTTOM = ["calendar", "inspiration", "news", "reminders"];
const hide = (...ids) => ids.reduce((l, id) => L.hide(l, id), base);
const PAGE = { width: 1680, height: 1050, gap: 16, top: 64, bottom: 32, side: 32 };
beforeEach(reset);

test("the page and the server have the same default", () => assert.deepEqual(plain(base), defaultLayout()));

// ---------- moving ----------

test("tiles swap inside their group only, and nothing else moves", () => {
  assert.deepEqual(plain(L.swap(base, BTC, SP).markets), [SP, BTC]);
  assert.deepEqual(plain(L.swap(base, "calendar", "reminders").bottom), ["reminders", "inspiration", "news", "calendar"]);
  for (const [a, b] of [[BTC, "calendar"], ["weather", BTC], ["news", "weather"], ["greet", "calendar"], ["news", "news"], ["news", "nope"]]) {
    assert.equal(L.canSwap(base, a, b), false, `${a} and ${b}`);
    assert.ok(L.same(L.swap(base, a, b), base));
  }
  assert.deepEqual(plain(base), defaultLayout(), "the layout itself is never changed");
});

test("move left and right skip hidden tiles, and stop at the ends", () => {
  const l = hide("inspiration");
  assert.equal(L.neighbour(l, "calendar", 1), "news");
  assert.equal(L.neighbour(l, "calendar", 1, true), "inspiration");
  assert.equal(L.neighbour(l, "calendar", -1), null);
  assert.equal(L.neighbour(l, "reminders", 1), null);
  assert.equal(L.neighbour(l, "weather", 1), null);
});

// ---------- hiding and replacing ----------

test("a hidden tile comes back to its own place; the greeting can't be hidden", () => {
  const l = L.hide(base, "inspiration");
  assert.deepEqual(plain(L.visible(l, "bottom")), ["calendar", "news", "reminders"]);
  assert.ok(L.same(L.show(l, "inspiration"), base));
  assert.ok(L.same(L.hide(base, "greet"), base));
  assert.deepEqual(plain(L.hiddenTiles(hide("reminders", "weather", BTC))), [BTC, "weather", "reminders"]);
});

test("replace offers hidden tiles of the same group and takes over the slot", () => {
  assert.equal(L.choices(base, "news").length, 0);
  const l = hide("calendar", BTC, "weather");
  assert.deepEqual(plain(L.choices(l, "news")), ["calendar"]);
  assert.deepEqual(plain(L.choices(l, SP)), [BTC]);
  assert.equal(L.choices(l, "weather").length, 0);
  const r = L.replace(l, "news", "calendar");
  assert.deepEqual(plain(L.visible(r, "bottom")), ["inspiration", "calendar", "reminders"]);
  assert.ok(L.isHidden(r, "news") && !L.isHidden(r, "calendar"));
  assert.ok(L.same(L.replace(l, "news", BTC), l));
});

// ---------- sizes ----------

test("the default is exactly the layout from before", () => {
  assert.deepEqual(plain(L.place(base, PAGE)), {
    greet: { left: 32, top: 64, width: 1072, height: 321 }, weather: { left: 1120, top: 64, width: 528, height: 578 },
    [BTC]: { left: 32, top: 401, width: 528, height: 241 }, [SP]: { left: 576, top: 401, width: 528, height: 241 },
    calendar: { left: 32, top: 658, width: 392, height: 360 }, inspiration: { left: 440, top: 658, width: 392, height: 360 },
    news: { left: 848, top: 658, width: 392, height: 360 }, reminders: { left: 1256, top: 658, width: 392, height: 360 },
  });
});

test("every combination of hidden tiles fills the page: no gap, no overlap, no overflow", () => {
  const all = plain(L.all(base));
  for (const [width, gap] of [[1680, 16], [1100, 16], [1873.4, 2], [2560, 24]]) {
    for (let bits = 0; bits < 2 ** all.length; bits++) {
      const l = hide(...all.filter((_, i) => bits & (1 << i))), boxes = Object.entries(L.place(l, { ...PAGE, width, gap })), name = `${width}: hidden ${l.hidden}`;
      assert.equal(boxes.length, 1 + all.length - l.hidden.length, name);
      let area = 0;
      for (const [id, b] of boxes) {
        assert.ok(b.width > 200 && b.height > 200, `${name}: ${id} is too small`);
        assert.ok(b.left >= 32 && b.top >= 64 && b.left + b.width <= width - 32 + 1 && b.top + b.height <= 1018, `${name}: ${id} sticks out`);
        area += (b.width + gap) * (b.height + gap);
        for (const [other, c] of boxes) if (id < other) assert.ok(b.left + b.width + gap <= c.left || c.left + c.width + gap <= b.left || b.top + b.height + gap <= c.top || c.top + c.height + gap <= b.top, `${name}: ${id} and ${other}`);
      }
      // With a gap added to each tile they cover everything between the margins.
      assert.ok(Math.abs(area / ((width - 64 + gap) * (1050 - 96 + gap)) - 1) < 0.002, `${name}: gap`);
    }
  }
});

test("tiles in a row are equally wide", () => {
  for (const off of [["news"], ["news", "calendar"], ["weather"], ["weather", BTC, "news"]]) {
    const l = hide(...off), at = L.place(l, PAGE);
    for (const g of ["markets", "bottom"]) {
      const w = L.visible(l, g).map((id) => at[id].width);
      assert.ok(Math.max(...w) - Math.min(...w) <= 1, `${off}: ${w}`);
    }
  }
});

// ---------- layouts that can't be trusted ----------

test("missing, invalid, from another version or with unknown tiles: the default", () => {
  const d = defaultLayout();
  assert.deepEqual(cleanLayout(d), d);
  for (const bad of [undefined, null, 7, "x", [], {}, { ...d, v: 2 }, { ...d, v: "1" }, { ...d, markets: undefined }, { ...d, markets: "BTC-USD" }, { ...d, bottom: [...BOTTOM, "stocks"] },
    { ...d, markets: ["calendar", SP] }, { ...d, bottom: ["news", "news", "calendar", "reminders"] }, { ...d, hidden: ["greet"] }, { ...d, hidden: null }, { ...d, hidden: [["news"]] }, { ...d, hidden: ["news", "news"] }]) {
    assert.equal(cleanLayout(bad), null, JSON.stringify(bad));
  }
  assert.deepEqual(Object.keys(cleanLayout({ ...d, x: 1, hidden: ["weather"] })), ["v", "markets", "bottom", "hidden"]);
});

test("a tile added to the product later starts out hidden, and the rest stays", () => {
  const tiles = { markets: [BTC, SP], bottom: [...BOTTOM, "stocks"] };
  const l = cleanLayout({ v: 1, markets: [SP, BTC], bottom: ["news", "calendar", "reminders", "inspiration"], hidden: ["weather"] }, tiles);
  assert.deepEqual(l, { v: 1, markets: [SP, BTC], bottom: ["news", "calendar", "reminders", "inspiration", "stocks"], hidden: ["weather", "stocks"] });
});

test("the copy in the browser is checked too", () => {
  assert.ok(L.valid(L.swap(hide("weather"), BTC, SP), base));
  for (const bad of [null, {}, { ...base, v: 2 }, { ...base, bottom: ["news"] }, { ...base, hidden: ["greet"] }]) assert.equal(L.valid(bad, base), false);
});

// ---------- saving ----------

const mine = { v: 1, markets: [SP, BTC], bottom: ["news", "calendar", "reminders", "inspiration"], hidden: ["weather", "news"] };
const layoutOf = async (b) => (await b.get("/api/layout")).layout?.saved;

test("saved to the account: other browsers and paired devices get it, other people don't", async () => {
  const a = await ready("anna"), bob = browser();
  await bob.signIn("bob");
  const res = await a.post("/api/settings", { layout: mine });
  assert.deepEqual(await res.json(), { layout: { base: defaultLayout(), saved: mine } });
  const a2 = browser(), tv = await paired(a);
  await a2.signIn("anna");
  for (const b of [a, a2, tv]) {
    assert.deepEqual(await layoutOf(b), mine);
    assert.deepEqual((await b.board()).layout.saved, mine);
  }
  assert.equal(await layoutOf(bob), null);
  assert.equal(JSON.parse(blobs.settings.get("anna").value).source, "mine", "the other settings stay");
});

test("signed out: the default, and nothing to read or save", async () => {
  await (await ready("anna")).post("/api/settings", { layout: mine });
  const out = browser();
  assert.deepEqual(await out.get("/api/layout"), { signedIn: false, layout: null });
  assert.equal((await out.board()).layout, null);
  assert.equal((await out.post("/api/settings", { layout: mine })).status, 401);
});

test("only your own: an account named in the request is ignored, a paired device can't save", async () => {
  const a = await ready("anna"), bob = browser();
  await bob.signIn("bob");
  await a.post("/api/settings", { layout: mine });
  await bob.post("/api/settings?uid=anna", { layout: { ...mine, hidden: [] }, uid: "anna" });
  assert.deepEqual(await layoutOf(a), mine);
  assert.equal((await (await paired(a)).post("/api/settings", { layout: defaultLayout() })).status, 403);
  assert.deepEqual(await layoutOf(a), mine);
});

test("nonsense is refused and a failed save changes nothing", async () => {
  const a = await ready("anna");
  await a.post("/api/settings", { layout: mine });
  for (const layout of [{}, null, { ...mine, bottom: ["evil"] }]) assert.equal((await a.post("/api/settings", { layout })).status, 400);
  world.failWrites = "settings";
  assert.equal((await a.post("/api/settings", { layout: defaultLayout() })).status, 500);
  assert.deepEqual(await layoutOf(a), mine);
});

test("saving the default removes the layout; a broken one in the store gives the default", async () => {
  const a = await ready("anna");
  await a.post("/api/settings", { layout: mine });
  await a.post("/api/settings", { layout: defaultLayout() });
  const s = JSON.parse(blobs.settings.get("anna").value);
  assert.equal("layout" in s, false);
  blobs.settings.set("anna", { value: JSON.stringify({ ...s, layout: { ...mine, bottom: ["gone", "news"] } }) });
  assert.deepEqual((await a.board()).layout, { base: defaultLayout(), saved: null });
});
