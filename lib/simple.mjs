// Simple view: is it on, and does it show the prices. Saved with a person's settings (see settings.mjs):
//   { on, prices, at }
// at is the time of the last switch. A paired device can switch by itself until that changes.

import { store } from "./store.mjs";
import { layoutFor } from "./layout.mjs";

// Safe to use, whatever is saved. Off, with prices, until someone chooses otherwise.
export function simpleFor(settings) {
  const s = settings?.simple;
  return { on: s?.on === true, prices: s?.prices !== false, at: Number.isFinite(s?.at) ? s.at : 0 };
}

// patch: { on, prices }, either one. Null when it is neither.
export function simpleToSave(settings, patch) {
  if (!patch || typeof patch !== "object") return null;
  const keys = ["on", "prices"].filter((k) => patch[k] !== undefined);
  if (!keys.length || !keys.every((k) => typeof patch[k] === "boolean")) return null;
  const s = simpleFor(settings);
  for (const k of keys) s[k] = patch[k];
  if (keys.includes("on")) s.at = Math.max(Date.now(), s.at + 1);
  return s;
}

// What the page needs before it can show anything.
export async function getLook(user) {
  const settings = await store("settings").get(user.uid, { type: "json" });
  return { layout: layoutFor(settings), simple: simpleFor(settings) };
}
