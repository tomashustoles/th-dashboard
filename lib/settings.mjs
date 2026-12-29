// What a person chose, saved with their account: settings/<google sub>
//   { source, topic, folder: { id, name } | null, dismissed: { drive, tasks }, ranges: { "BTC-USD": "24h" }, layout: see layout.mjs, simple: see simple.mjs }

import { store } from "./store.mjs";
import { connection } from "./auth.mjs";
import { driveFolder, folderNamed } from "./google.mjs";
import { TOPICS } from "./inspiration/photos.mjs";
import { CONFIG } from "./config.mjs";
import { marketKey, validRange } from "./markets.mjs";
import { layoutToSave } from "./layout.mjs";
import { simpleToSave } from "./simple.mjs";

export const DEFAULTS = { source: "photos", topic: "mix", folder: null, dismissed: {}, ranges: {} };
const OLD_FOLDER = process.env.INSPIRATION_FOLDER || "Inspiration";

const read = (user) => store("settings").get(user.uid, { type: "json" });
const write = async (user, s) => { await store("settings").setJSON(user.uid, s); return s; };

export async function getSettings(user) {
  if (!user) return DEFAULTS;
  const saved = await read(user);
  if (saved && !saved.findFolder) return { ...DEFAULTS, ...saved };

  // First visit since sources can be chosen. People who used their own Drive folder keep it.
  // findFolder: the folder still has to be looked up, because Drive didn't answer yet.
  const drive = await connection(user, "drive");
  if (!saved && !drive.legacy) return DEFAULTS;
  const s = { ...DEFAULTS, ...saved, source: "mine", findFolder: true };
  if (drive.status !== "ok") return s;
  try {
    const folder = await folderNamed(user, OLD_FOLDER);
    const { findFolder, ...rest } = s;
    return await write(user, folder ? { ...rest, folder } : { ...rest, source: "photos" });
  } catch (e) {
    console.log("old folder:", e.message);
    return saved ? s : write(user, s);
  }
}

export class SettingsError extends Error {}

// patch: any of { source, topic, folder: <id>, dismiss: { drive, tasks }, ranges: { <market>: range }, layout, simple: { on, prices } }. Returns the saved settings.
export async function updateSettings(user, patch) {
  const s = structuredClone(await getSettings(user));
  if (patch.topic !== undefined) {
    if (!Object.hasOwn(TOPICS, patch.topic)) throw new SettingsError("Unknown topic");
    s.topic = patch.topic;
  }
  if (patch.folder !== undefined) {
    const folder = /^[\w-]{5,}$/.test(patch.folder) ? await driveFolder(user, patch.folder) : null;
    if (!folder) throw new SettingsError("That folder can't be opened");
    s.folder = folder;
    delete s.findFolder;
  }
  if (patch.source !== undefined) {
    if (!["design", "photos", "mine"].includes(patch.source)) throw new SettingsError("Unknown source");
    if (patch.source === "mine" && (!s.folder || (await connection(user, "drive")).status !== "ok")) throw new SettingsError("Choose a folder first");
    s.source = patch.source;
    if (s.source !== "mine") delete s.findFolder;
  }
  for (const k of ["drive", "tasks"]) if (patch.dismiss && typeof patch.dismiss[k] === "boolean") s.dismissed[k] = patch.dismiss[k];
  if (patch.ranges !== undefined) {
    const known = CONFIG.markets.map(marketKey);
    for (const [k, r] of Object.entries(patch.ranges || {})) {
      if (!known.includes(k) || !validRange(r)) throw new SettingsError("Unknown market or range");
      s.ranges = { ...s.ranges, [k]: r };
    }
  }
  if (patch.layout !== undefined) {
    const { ok, layout } = layoutToSave(patch.layout);
    if (!ok) throw new SettingsError("Unknown layout");
    if (layout) s.layout = layout; else delete s.layout;
  }
  if (patch.simple !== undefined) {
    const simple = simpleToSave(s, patch.simple);
    if (!simple) throw new SettingsError("Unknown choice for Simple view");
    s.simple = simple;
  }
  return write(user, s);
}
