// Personal data for a signed-in user: Google Tasks and the Drive "Inspiration" folder.

import { cached } from "./sources.mjs";
import { tokenScopes } from "./auth.mjs";

// Run fn(token). On a 401/403, retry once with a brand-new token; if Google still
// says the permissions are missing, add what this sign-in actually allows.
async function withToken(user, fn) {
  try { return await fn(await user.token()); }
  catch (e) {
    if (!/answered 40[13]/.test(e.message)) throw e;
    const token = await user.token(true);
    try { return await fn(token); }
    catch (e2) {
      if (/insufficient|scope/i.test(e2.message)) {
        const sc = await tokenScopes(token).catch(() => []);
        e2.message += ` This sign-in allows: ${sc.join(", ") || "nothing readable"}.`;
      }
      throw e2;
    }
  }
}

export const INSPIRATION_FOLDER = process.env.INSPIRATION_FOLDER || "Inspiration";

async function gget(token, url) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    // Keep Google's own explanation, e.g. "Google Tasks API has not been used in project … or it is disabled".
    const j = await res.json().catch(() => ({}));
    const msg = (j.error && (j.error.message || j.error.status)) || res.statusText || "";
    throw new Error(`Google answered ${res.status}${msg ? ": " + msg.split("\n")[0].slice(0, 300) : ""}`);
  }
  return res.json();
}

// Google Reminders moved into Google Tasks in 2023, so this covers both.
export async function googleTasks(user, max = 30) {
  return cached(`tasks:${user.uid}`, 60e3, () => withToken(user, async (token) => {
    const lists = (await gget(token, "https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=20")).items || [];
    const all = await Promise.all(lists.map(async (l) => {
      const q = "showCompleted=false&showHidden=false&maxResults=100";
      const items = (await gget(token, `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(l.id)}/tasks?${q}`)).items || [];
      return items.filter((t) => t.title && !t.parent && t.status !== "completed")
        .map((t) => ({ title: t.title, due: t.due || null, list: l.title, updated: t.updated || "" }));
    }));
    const out = all.flat();
    // Dated first, earliest on top; then undated, newest first.
    out.sort((a, b) => (a.due && b.due ? a.due.localeCompare(b.due) : a.due ? -1 : b.due ? 1 : b.updated.localeCompare(a.updated)));
    return { items: out.slice(0, max), multiList: lists.length > 1 };
  }));
}

// Images in the user's Drive folder named "Inspiration" (and its direct contents only).
export async function driveInspiration(user) {
  return cached(`drive:${user.uid}`, 10 * 60e3, () => withToken(user, async (token) => {
    const fq = encodeURIComponent(`name='${INSPIRATION_FOLDER.replace(/'/g, "\\'")}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const folders = (await gget(token, `https://www.googleapis.com/drive/v3/files?q=${fq}&fields=files(id)&pageSize=10`)).files || [];
    if (!folders.length) return { folder: false, items: [] };
    const parents = folders.map((f) => `'${f.id}' in parents`).join(" or ");
    const q = encodeURIComponent(`(${parents}) and mimeType contains 'image/' and trashed=false`);
    const items = [];
    let page = "";
    do {
      const j = await gget(token, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name)&pageSize=1000&orderBy=createdTime desc${page ? `&pageToken=${page}` : ""}`);
      for (const f of j.files || []) items.push([f.id, f.name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_-]+/g, " ")]);
      page = j.nextPageToken || "";
    } while (page && items.length < 5000);
    return { folder: true, items };
  }));
}

// A JPEG/PNG thumbnail of one Drive image, 800 px on the long side.
// Drive makes the thumbnail, so HEIC or WebP originals still work in old browsers.
export async function driveThumbnail(user, id) {
  return withToken(user, async (token) => {
    const meta = await gget(token, `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?fields=thumbnailLink,parents`);
    if (!meta.thumbnailLink) throw new Error("no thumbnail");
    const res = await fetch(meta.thumbnailLink.replace(/=s\d+$/, "=s800"), {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`thumbnail ${res.status}`);
    return res;
  });
}
