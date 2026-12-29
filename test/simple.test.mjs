// npm test: who sees Simple view, who can switch it, and that the layout from Customize is left alone.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { reset, world, blobs, browser, ready, paired } from "./fake.mjs";
import { simpleFor, simpleToSave } from "../lib/simple.mjs";

beforeEach(reset);
const simpleOf = async (b) => { const { on, prices } = (await b.get("/api/layout")).simple; return [on, prices]; };
const save = (b, simple) => b.post("/api/settings", { simple });
const layout = { v: 1, markets: ["^GSPC", "BTC-USD"], bottom: ["news", "calendar", "reminders", "inspiration"], hidden: ["weather"] };

test("off, with prices, until someone chooses otherwise; broken values too", () => {
  for (const bad of [undefined, null, {}, { simple: null }, { simple: 7 }, { simple: { on: "yes", prices: 1, at: "x" } }]) assert.deepEqual(simpleFor(bad), { on: false, prices: true, at: 0 });
});

test("saved to the account: other browsers and paired devices get it, other people don't", async () => {
  const a = await ready("anna"), bob = browser(), a2 = browser(), tv = await paired(a);
  await bob.signIn("bob"); await a2.signIn("anna");
  const { simple } = await (await save(a, { on: true })).json();
  assert.equal(simple.on, true);
  for (const b of [a, a2, tv]) {
    assert.deepEqual(await simpleOf(b), [true, true]);
    assert.deepEqual((await b.board()).simple, simple);
  }
  assert.deepEqual(await simpleOf(bob), [false, true]);
});

test("switching and the prices are separate, and only a switch changes the time", async () => {
  const a = await ready("anna");
  const first = (await (await save(a, { on: true })).json()).simple;
  const second = (await (await save(a, { prices: false })).json()).simple;
  assert.deepEqual(second, { ...first, prices: false });
  const third = (await (await save(a, { on: false })).json()).simple;
  assert.ok(third.at > second.at, "also within the same millisecond");
  assert.deepEqual([third.on, third.prices], [false, false]);
});

test("the layout from Customize and the other settings stay", async () => {
  const a = await ready("anna");
  await a.post("/api/settings", { layout });
  const before = JSON.parse(blobs.settings.get("anna").value);
  await save(a, { on: true }); await save(a, { prices: false }); await save(a, { on: false });
  const { simple, ...after } = JSON.parse(blobs.settings.get("anna").value);
  assert.equal(simple.on, false);
  assert.deepEqual(after, before);
  await a.post("/api/settings", { layout: { ...layout, hidden: [] } });
  assert.deepEqual(await simpleOf(a), [false, false]);
});

test("signed out and paired devices can't save; the page knows which it is", async () => {
  const a = await ready("anna"), tv = await paired(a), out = browser();
  assert.equal((await save(out, { on: true })).status, 401);
  assert.equal((await save(tv, { on: true })).status, 403);
  assert.deepEqual(await simpleOf(a), [false, true]);
  assert.equal((await tv.get("/api/layout")).paired, true);
  assert.equal((await a.get("/api/layout")).paired, false);
  assert.equal((await out.board()).simple, null);
});

test("nonsense is refused and a failed save changes nothing", async () => {
  const a = await ready("anna");
  for (const bad of [null, {}, 7, { on: "yes" }, { on: true, prices: 0 }, { at: 5 }]) assert.equal((await save(a, bad)).status, 400, JSON.stringify(bad));
  assert.equal(simpleToSave({}, { on: true, at: 5, x: 1 }).x, undefined);
  world.failWrites = "settings";
  assert.equal((await save(a, { on: true })).status, 500);
  assert.deepEqual(await simpleOf(a), [false, true]);
});
