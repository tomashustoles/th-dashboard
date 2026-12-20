// GET /og.png
// The share image for X, iMessage and others, drawn on request so the greeting card
// in the screenshot always shows the current time, date and world clocks.
// The rest of the card is a saved image (lib/og-assets.mjs).

import { Resvg } from "@resvg/resvg-js";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { CONFIG } from "../../lib/config.mjs";
import { LAYOUT, BASE_JPG, INTER_REGULAR, INTER_SEMIBOLD, INTER_BOLD } from "../../lib/og-assets.mjs";

const TZ = process.env.TZ_NAME || "Europe/Prague";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// resvg reads fonts from files, so write the bundled ones to a temp folder once.
let fontFiles = null;
function fonts() {
  if (fontFiles) return fontFiles;
  const dir = path.join(os.tmpdir(), "ahoyboard-og-fonts");
  fs.mkdirSync(dir, { recursive: true });
  fontFiles = [["Inter-Regular.otf", INTER_REGULAR], ["Inter-SemiBold.otf", INTER_SEMIBOLD], ["Inter-Bold.otf", INTER_BOLD]].map(([name, b64]) => {
    const p = path.join(dir, name);
    if (!fs.existsSync(p)) fs.writeFileSync(p, Buffer.from(b64, "base64"));
    return p;
  });
  return fontFiles;
}

function partsIn(tz, date) {
  const p = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
    hour: "2-digit", minute: "2-digit", weekday: "short",
  }).formatToParts(date);
  const g = (t) => p.find((x) => x.type === t).value;
  return {
    y: +g("year"), m: +g("month") - 1, d: +g("day"), hh: g("hour"), mm: g("minute"),
    wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday")),
  };
}

function isoWeek(y, m, d) {
  const t = new Date(Date.UTC(y, m, d));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function svg(now) {
  const L = LAYOUT, t = partsIn(TZ, now);
  const h = +t.hh;
  const part = h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : h < 22 ? "Good evening" : "Good night";
  const place = TZ.split("/").pop().replace(/_/g, " ").toUpperCase();
  const label = 'font-family="Inter" font-weight="600" font-size="13" letter-spacing="1.56" fill="#8E8E8E"';

  const clocks = CONFIG.clocks.slice(0, L.clocks.xs.length).map((c, i) => {
    const ct = partsIn(c.tz, now), x = L.clocks.xs[i];
    return `<text x="${x}" y="${L.clocks.labelBaseline}" ${label}>${esc(c.label.toUpperCase())}</text>` +
      `<text x="${x}" y="${L.clocks.valueBaseline}" font-family="Inter" font-weight="700" font-size="17" fill="#F5F5F5">${ct.hh}:${ct.mm}</text>`;
  }).join("");

  // Calendar card: year, week, month and this month's dates, Monday first, today in a circle.
  const C = L.cal, week = isoWeek(t.y, t.m, t.d);
  const first = (new Date(Date.UTC(t.y, t.m, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(t.y, t.m + 1, 0)).getUTCDate();
  let cal = `<text x="${C.year.x}" y="${C.year.baseline}" ${label}>${t.y}</text>` +
    `<text x="${C.week.right}" y="${C.week.baseline}" text-anchor="end" font-family="Inter" font-weight="400" font-size="12" fill="#8E8E8E">Week ${week}</text>` +
    `<text x="${C.month.x}" y="${C.month.baseline}" font-family="Inter" font-weight="700" font-size="24" letter-spacing="-0.24" fill="#F5F5F5">${MONTHS[t.m]}</text>`;
  for (let day = 1; day <= days; day++) {
    const i = first + day - 1, col = i % 7, row = Math.floor(i / 7);
    const x = C.cols[col], top = C.firstRowTop + row * C.rowHeight;
    let fill = day < t.d || col > 4 ? "#8E8E8E" : "#F5F5F5";
    if (day === t.d) {
      cal += `<circle cx="${x}" cy="${top + C.circle.centerInRow}" r="${C.circle.size / 2}" fill="#F5F5F5"/>`;
      fill = "#000000";
    }
    cal += `<text x="${x}" y="${top + C.digitBaseline}" text-anchor="middle" font-family="Inter" font-weight="600" font-size="15" fill="${fill}">${day}</text>`;
  }

  const s = L.shot, c = s.clip;
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630" viewBox="0 0 1200 630">
  <defs><clipPath id="shot"><rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="${c.r}"/></clipPath></defs>
  <image x="0" y="0" width="1200" height="630" xlink:href="data:image/jpeg;base64,${BASE_JPG}"/>
  <g clip-path="url(#shot)"><g transform="translate(${s.x} ${s.y}) scale(${s.scale})">
    <text x="${L.day.x}" y="${L.day.baseline}" ${label}>${esc(place)} · WEEK ${isoWeek(t.y, t.m, t.d)}</text>
    <text font-family="Inter" font-weight="700" font-size="56" letter-spacing="-1.68" fill="#F5F5F5">
      <tspan x="${L.greet.x}" y="${L.greet.baseline}">${part}, it’s <tspan fill="#FF453A">${t.hh}:${t.mm}</tspan>. Today is</tspan>
      <tspan x="${L.greet.x}" y="${L.greet.baseline + L.greet.lineHeight}">${DAYS[t.wd]}, ${MONTHS[t.m]} ${t.d}, ${t.y}.</tspan>
    </text>
    ${clocks}
    ${cal}
  </g></g>
</svg>`;
}

export function renderPng(date) {
  return new Resvg(svg(date), {
    fitTo: { mode: "width", value: 1200 },
    font: { fontFiles: fonts(), loadSystemFonts: false, defaultFontFamily: "Inter" },
  }).render().asPng();
}

export default async () => {
  const png = renderPng(new Date());
  return new Response(png, {
    headers: {
      "Content-Type": "image/png",
      // A minute at most, so each share shows the time it was shared.
      "Cache-Control": "public, max-age=60",
      "Netlify-CDN-Cache-Control": "public, s-maxage=60",
    },
  });
};

export const config = { path: "/og.png" };
