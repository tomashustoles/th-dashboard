// What the tiles and tooltips say, and where the tooltip goes. chart-hover.js, without a page.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const window = { Intl };
vm.runInNewContext(fs.readFileSync(new URL("../public/chart-hover.js", import.meta.url), "utf8"), { window, document: {}, Date });
const F = window.AhoyFormat, H = window.AhoyHover, plain = (x) => JSON.parse(JSON.stringify(x));
const at = (iso) => Date.parse(iso) / 1000;
const PRAGUE = { tz: "Europe/Prague", offset: 60 };

const btc = { label: "BTC-USD", prefix: "$", decimals: 0, price: 110, open: true, allDay: true, session: null, offsetMin: null, views: {
  "24h": { start: 100, high: 120, low: 90, t: [at("2026-12-27T18:00:00Z"), at("2026-12-27T23:30:00Z"), at("2026-12-28T17:52:00Z")], p: [100, 95, 110] },
  "12m": { start: 50, high: 200, low: 40, t: [at("2025-12-28T00:00:00Z"), at("2026-12-27T00:00:00Z"), at("2026-12-28T17:52:00Z")], p: [50, 100, 110] } } };
const spx = { label: "S&P 500", prefix: "", decimals: 2, price: 7403.26, open: true, allDay: false, session: "2026-12-28", offsetMin: -300, views: {
  "24h": { start: 7430.93, high: 7408.61, low: 7379.1, t: [at("2026-12-28T14:30:00Z"), at("2026-12-28T17:52:00Z")], p: [7395, 7403.26] },
  "12m": { start: 6929.94, high: 7844.52, low: 6316.91, t: [at("2025-12-26T00:00:00Z"), at("2026-12-28T00:00:00Z")], p: [6929.94, 7403.26] } } };

test("numbers: grouped, a real minus, never -0 or NaN", () => {
  assert.equal(F.num(1234567.891, 2), "1,234,567.89");
  assert.equal(F.num(-1384.31, 0), "\u22121,384");
  assert.equal(F.num(-0.001, 2), "0.00");
  for (const x of [null, undefined, NaN, Infinity]) assert.equal(F.num(x, 2), "\u2013");
});

test("changes: value and percent since the start", () => {
  assert.equal(F.changeText(110, 100, "$", 0), "+$10 (+10.00%)");
  assert.equal(F.changeText(7403.26, 7430.93, "", 2), "\u221227.67 (\u22120.37%)");
  assert.equal(F.changeText(100, 100, "$", 0), "+$0 (+0.00%)");
  for (const start of [0, null, NaN]) assert.equal(F.changeText(5, start, "", 2), "\u2013");
});

test("labels: 24h, Today or the date of the session, 12 months", () => {
  assert.deepEqual([F.period(btc, "24h"), F.period(btc, "12m"), F.period(spx, "24h"), F.period({ ...spx, open: false, session: "2026-12-04" }, "24h")], ["24h", "12 months", "Today", "Dec 4"]);
  assert.deepEqual([F.rangeName(btc, "24h"), F.rangeName(spx, "24h"), F.rangeName(spx, "12m")], ["24H", "1D", "12M"]);
});

test("tooltip, 24 hours: price, local date and time, change", () => {
  assert.deepEqual(plain(F.marketTip(btc, "24h", 1, PRAGUE)), { title: "$95", rows: [["December 28, 00:30"], ["\u2212$5 (\u22125.00%)"]] });
  assert.deepEqual(plain(F.marketTip(btc, "24h", 0, PRAGUE)).rows[1], ["+$0 (+0.00%)"]);
});

test("tooltip, 12 months: the full date, whatever the time zone", () => {
  for (const where of [PRAGUE, { tz: "America/Los_Angeles", offset: -480 }, { tz: "Asia/Tokyo", offset: 540 }]) {
    assert.equal(F.marketTip(btc, "12m", 1, where).rows[0][0], "December 27, 2026");
    assert.equal(F.marketTip(spx, "12m", 1, where).rows[0][0], "December 28, 2026");
  }
  assert.equal(F.marketTip(btc, "12m", 2, PRAGUE).rows[0][0], "December 28, 2026, 18:52");
});

test("S&P 500 times name their zone when it isn't the market's", () => {
  const time = (tz, offset) => F.marketTip(spx, "24h", 0, { tz, offset }).rows[0][0];
  assert.equal(time("America/New_York", -300), "December 28, 09:30");
  assert.equal(time("Europe/Prague", 60), "December 28, 15:30 CET");
  assert.equal(time("America/Chicago", -360), "December 28, 08:30 CST");
  assert.equal(time("Asia/Kolkata", 330), "December 28, 20:00 UTC+5:30");
  assert.equal(time("Nowhere/Else", 60), "December 28, 15:30 UTC+1");   // a browser that doesn't know the zone
});

test("clock changes: each point has the offset of its own moment", () => {
  assert.equal(F.offsetAt(at("2026-10-25T00:30:00Z"), "Europe/Prague", 60), 120);
  assert.equal(F.offsetAt(at("2026-10-25T01:30:00Z"), "Europe/Prague", 60), 60);
  assert.equal(F.offsetAt(at("2026-12-28T23:30:00Z"), "Europe/London", 0), 0);
});

test("a newer price moves the last point, and High and Low with it", () => {
  const v = F.latest({ ...btc, price: 130 }, "24h");
  assert.deepEqual([v.p.at(-1), v.high, v.low, v.start], [130, 130, 90, 100]);
  assert.equal(btc.views["24h"].p.at(-1), 110);
});

test("a range that can't be drawn is refused", () => {
  const good = btc.views["24h"];
  assert.equal(F.usable(good), true);
  for (const bad of [null, {}, { ...good, p: [1] }, { ...good, p: [1, null, 2] }, { ...good, start: NaN }, { ...good, high: undefined }]) assert.equal(F.usable(bad), false);
});

test("weather: only what the service returned", () => {
  assert.deepEqual(plain(F.weatherTip({ label: "20:00", temp: -3, feels: -5, text: "Rain", rain: 0, wind: 20 }, "km/h")),
    { title: "20:00 \u00b7 \u22123\u00b0", rows: [["Rain"], ["Feels like", "\u22125\u00b0"], ["Chance of rain", "0%"], ["Wind", "20 km/h"]] });
  assert.deepEqual(plain(F.weatherTip({ label: "20:00", temp: 3, feels: null, text: null, rain: null, wind: null }, "km/h")), { title: "20:00 \u00b7 3\u00b0", rows: [] });
});

test("year: days passed, days left, week; and the text for screen readers", () => {
  assert.equal(F.tipText(F.yearTip(362, 365, 53, 2026)), "2026, Days passed 362, Days left 3, Current week 53");
  assert.equal(F.marketSummary(spx, "24h"), "S&P 500 chart, today. Now 7,403.26, change \u221227.67 (\u22120.37%). High 7,408.61, low 7,379.10.");
});

test("the tooltip stays on the screen and off the point", () => {
  const box = { left: 10, top: 300, right: 380, bottom: 364 }, W = 160, T = 76;
  for (const vw of [320, 390, 1680]) for (const vh of [500, 900]) for (let x = 10; x <= Math.min(vw - 10, 380); x += 7) for (const y of [300, 330, 364]) {
    const p = H.position({ x, y }, box, W, T, vw, vh, false);
    assert.ok(p.x >= 8 && p.x + W <= vw - 8 && p.y >= 8 && p.y + T <= vh - 8, `off the screen at ${x}`);
    assert.ok(x < p.x || x > p.x + W || y < p.y || y > p.y + T, `covers the point at ${x}`);
  }
});

test("the nearest point, also past both ends", () => {
  const xs = [0, 10, 20];
  assert.deepEqual([-50, 4, 6, 14, 16, 99].map((x) => H.nearest(xs, x)), [0, 0, 1, 1, 2, 2]);
  assert.equal(H.nearest([5], 100), 0);
});
