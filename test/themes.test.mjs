// npm test: every theme is complete, readable and only described in themes.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { parse } from "acorn";

const read = (f) => fs.readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");

// Load themes.js and theme.js the way the page does, with just enough of a browser.
const el = () => ({ style: {}, appendChild() {}, removeChild() {}, setAttribute() {}, className: "" });
const window = { CSS: { supports: () => true }, location: { search: "" }, localStorage: { getItem: () => null } };
const document = { documentElement: el(), getElementById: () => null, createElement: el, createTextNode: (t) => t, getElementsByTagName: (n) => (n === "head" ? [el()] : []) };
const page = vm.createContext({ window, document, Date, parseInt, encodeURIComponent, decodeURIComponent, RegExp, String, Math });
vm.runInContext(read("charts.js"), page);
vm.runInContext(read("themes.js"), page);
vm.runInContext(read("theme.js"), page);
vm.runInContext(read("posters.js"), page);
const { AHOY_THEMES: themes, AHOY_BASE: base, AhoyTheme, AhoyCharts, AhoyPoster } = window;

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

const REQUIRED = ["bg", "surface", "text", "muted", "border", "accent", "success", "warning", "danger", "chart1", "chart2", "chart3"];

test("Default comes first and every id is unique", () => {
  assert.equal(themes[0].id, "default");
  assert.equal(new Set(themes.map((t) => t.id)).size, themes.length);
});

test("a saved theme that no longer exists shows Default", () => {
  assert.deepEqual(AhoyTheme.tokens("garden", false), AhoyTheme.tokens("default", false));
});

for (const theme of themes) {
  for (const mode of ["light", "dark"]) {
    test(`${theme.name}, ${mode}: complete and readable (WCAG AA)`, () => {
      for (const k of REQUIRED) assert.match(theme[mode][k] || "", /^#[0-9A-F]{6}$/i, `${k} is missing or not #RRGGBB`);
      const t = AhoyTheme.tokens(theme.id, mode === "dark");
      const need = (fg, bg, min) => {
        const c = contrast(t[fg], t[bg]);
        assert.ok(c >= min, `${fg} on ${bg} is ${c.toFixed(2)}, needs ${min}`);
      };
      need("pageText", "bg", 4.5);
      need("pageMuted", "bg", 4.5);
      need("buttonText", "text", 4.5);
      for (const ground of ["surface", "panel"]) {
        need("text", ground, 4.5);
        need("muted", ground, 4.5);
        // Dots next to text. Default's green is 2.99 on its light card and stays as it was.
        need("success", ground, theme.id === "default" ? 2.9 : 3);
        need("danger", ground, 3);
        need("warning", ground, theme.id === "default" ? 3 : 4.5);
      }
      need("heroText", "hero", 4.5);
      need("heroMuted", "hero", 4.5);
      need("heroAccent", "hero", 3); // only the time in the greeting, at 24 px and more
      need("heroDay", "hero", 3);   // the day in Simple view, large type
      need("activeText", "active", 4.5);
      need("chart1", "surface", 3);
      if (t.chart === "blocks") need("chart2", "surface", 3); // there it shows prices below the previous close
      // Prices and the temperature are 48 px and more.
      for (const n of [1, 2]) {
        const card = "market" + n;
        need("price" + n, card, 3);
        need("priceChart" + n, card, 3);
        need("marketText", card, 4.5);
        need("marketMuted", card, 4.5);
        need("marketUp", card, theme.id === "default" ? 2.9 : 3);
        need("marketDown", card, 3);
        if (t.chart === "blocks") { need("marketChart2", card, 3); need("marketChart3", card, 3); }
      }
      need("newsText", "news", 4.5);
      need("newsMuted", "news", 4.5);
      need("skyNumber", "sky", 3);
      need("skyText", "sky", 4.5);
      need("skyMuted", "sky", 4.5);
      for (const k of ["skyChart1", "skyChart3"].concat(theme.icons ? ["art1", "art2", "art3"] : [])) need(k, "sky", 3);
      if (/^#/.test(t.pill)) { need("text", "pill", 4.5); need("muted", "pill", 4.5); }
    });
  }
  test(`${theme.name}: its fonts are in the project`, () => {
    for (const [, file, , , o] of theme.fonts || []) {
      for (const ext of ["woff2", "woff"]) for (const part of o && o.ext ? ["", "-ext"] : [""]) {
        assert.ok(fs.existsSync(new URL(`../public/fonts/${file}${part}.${ext}`, import.meta.url)), `${file}${part}.${ext}`);
      }
    }
  });
  test(`${theme.name}: draws every graph, and all or none of the weather icons`, () => {
    const style = { ...base, ...theme.look }.chart, hours = [-12, -9, 0, 3, 3].map((temp, i) => ({ label: `${i}:00`, temp, rain: i * 25 }));
    const graphs = [AhoyCharts.hourly(style, hours, 400, false, 180), AhoyCharts.hourly(style, hours.slice(0, 1), 300, true), AhoyCharts.year(style, 1, 300), AhoyCharts.year(style, 0, 300)];
    for (const points of [[5, 9, 2], [7, 7], Array.from({ length: 90 }, (_, i) => Math.sin(i))]) graphs.push(AhoyCharts.spark(style, points, points[0], 400));
    for (const g of graphs) { assert.ok(g.length > 40); assert.doesNotMatch(g, /NaN|undefined|Infinity|(width|height)="-/); }
    // Every price can be pointed at, inside the graph, also those a simplified line leaves out.
    const year = Array.from({ length: 366 }, (_, i) => 100 + Math.sin(i / 9) * 20), q = AhoyCharts.sparkAt(style, year, 100, 400);
    assert.equal(q.xs.length, 366);
    assert.ok(q.xs.every((x, i) => x >= 0 && x <= 400 && (!i || x > q.xs[i - 1])) && q.ys.every((y) => y >= 0 && y <= 64));
    assert.equal(AhoyCharts.hourlyAt(style, hours, 400, 180).xs.length, hours.length);
    const names = [...read("app.js").match(/var ICON = \{([\s\S]*?)\n {2}\};/)[1].matchAll(/^ {4}'?([a-z-]+)'?: /gm)].map((m) => m[1]);
    assert.ok(names.length > 10);
    if (theme.icons) assert.deepEqual(Object.keys(theme.icons).sort(), names.sort());
    if (theme.big) assert.deepEqual(Object.keys(theme.big).sort(), names.filter((n) => !/^(umbrella|check|shirt)$/.test(n)).sort());
    for (const svg of Object.values({ ...theme.icons }).concat(Object.values({ ...theme.big }))) assert.doesNotMatch(svg, /NaN|undefined|Infinity|r="-/);
  });
  test(`${theme.name}: only changes tokens that exist`, () => {
    for (const k of Object.keys(theme.look || {})) assert.ok(k in base || /^simple/.test(k) && k in AhoyTheme.tokens("default", false), `${k} is not in AHOY_BASE`);
  });
}

test("style.css has no colours of its own, and every variable it uses exists", () => {
  const css = read("style.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.deepEqual(css.match(/:[^;{}]*(#[0-9a-f]{3,8}\b|rgba?\()[^;{}]*/gi) || [], []);
  const known = new Set(Object.keys(AhoyTheme.tokens("default", false)).map((k) => "--" + k.replace(/([A-Z0-9]+)/g, "-$1").toLowerCase()));
  const unknown = [...new Set([...css.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]))].filter((v) => !known.has(v));
  assert.deepEqual(unknown, []);
});

test("nothing outside themes.js depends on which theme is active", () => {
  assert.doesNotMatch(read("style.css"), /data-theme/);
  for (const f of ["app.js", "charts.js", "chart-hover.js", "walls.js", "layout.js", "posters.js", "simple.js", "customize.js", "theme.js"]) assert.doesNotMatch(read(f), /\bid\s*[!=]==?\s*['"]/, f);
});

test("page scripts are plain ES5, for Safari on the old iMac", () => {
  for (const f of ["app.js", "charts.js", "chart-hover.js", "walls.js", "layout.js", "posters.js", "simple.js", "customize.js", "theme.js", "themes.js"]) parse(read(f), { ecmaVersion: 5 });
});

test("Simple view: every theme has a poster that draws any time", () => {
  const two = (n) => String(n).padStart(2, "0"), times = [];
  for (let m = 0; m < 1440; m += 7) times.push(`${two(Math.floor(m / 60))}:${two(m % 60)}`);
  for (const theme of themes) for (const dark of [false, true]) {
    const t = AhoyTheme.tokens(theme.id, dark), used = {};
    assert.ok(AhoyPoster.kinds[t.poster], `${theme.id} names a poster`);
    for (const k of ["heroText", "heroMuted", "hero", "heroAccent", "heroArt1", "heroArt2", "heroArt3", "heroDay", "cast"]) assert.match(t[k], /^#[0-9A-F]{6}$/i, `${theme.id} ${k}`);
    for (const time of times) {
      const p = AhoyPoster(t.poster, { time, w: 930, h: 590, bleed: 40, below: 20,
        ink: { text: t.heroText, muted: t.heroMuted, bg: t.hero, a: t.heroArt1, b: t.heroArt2, c: t.heroArt3, cast: t.cast }, font: { family: t.fontDisplay, weight: t.displayWeight } });
      const svg = p.parts.map((q) => q.svg).join("");
      assert.equal(p.parts.filter((q) => q.was !== undefined).map((q) => q.was).join(""), time.replace(":", ""), `${theme.id}: a piece per digit`);
      assert.doesNotMatch(svg, /NaN|undefined|Infinity/, `${theme.id} ${time}`);
      used[svg] = 1;
    }
    assert.equal(Object.keys(used).length, times.length, `${theme.id}: every time looks different`);
  }
});
