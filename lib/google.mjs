// Personal data for a signed-in user: Google Tasks and the images in their Drive folder.
// Everything here takes the user from the session, never from the request.

import { connection, accessToken, markExpired, GoogleError } from "./auth.mjs";
import { store, seal, unseal } from "./store.mjs";

const DRIVE = "https://www.googleapis.com/drive/v3/files";
const HOUR = 3600e3;

async function gget(token, url) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  });
  if (res.ok) return res.json();
  const j = await res.json().catch(() => ({}));
  const why = JSON.stringify(j.error || "");
  // A 403 can also be a rate limit or an API that is switched off. Only missing permission counts as "access".
  const e = new GoogleError(`Google answered ${res.status}: ${why.slice(0, 300)}`,
    res.status === 401 || (res.status === 403 && /insufficient.{0,20}(scope|permission)|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(why)));
  e.status = res.status;
  throw e;
}

// Run fn(token). On an access error, retry once with a brand-new token; if Google still
// says no, the connection counts as expired and nothing calls Google until it's back.
async function withToken(user, service, fn) {
  const c = await connection(user, service);
  if (c.status !== "ok") throw new GoogleError(`${service} is not connected`, true);
  try {
    try { return await fn(await accessToken(user, service, c)); }
    catch (e) {
      if (!e.access) throw e;
      return await fn(await accessToken(user, service, c, true));
    }
  } catch (e) {
    if (e.access) {
      await markExpired(user, service, c.at);
      await store("recent").delete(`${user.uid}/${service}`);
    }
    throw e;
  }
}

// Keeps the last answer, encrypted, per user and service. Fresh for ttl; after a temporary
// error the old answer still counts for up to an hour. id: what it's about, e.g. the folder.
async function recent(user, service, id, ttl, fn) {
  const recents = store("recent"), key = `${user.uid}/${service}`;
  let old = null;
  try {
    const r = await recents.get(key, { type: "json" });
    if (r) { const v = JSON.parse(unseal(r.data)); if (v.id === id) old = { at: r.at, value: v.value }; }
  } catch { /* unreadable: as if it wasn't there */ }
  const age = old ? Date.now() - old.at : Infinity;
  const c = await connection(user, service);
  if (c.status === "ok" && age < ttl) return old.value;
  try {
    const value = await withToken(user, service, fn);
    // Not when the person disconnected or changed accounts in the meantime.
    const after = await connection(user, service);
    if (after.status === "ok" && after.at === c.at) await recents.setJSON(key, { at: Date.now(), data: seal(JSON.stringify({ id, value })) });
    return value;
  } catch (e) {
    if (!e.access && e.status !== 404 && age < HOUR) return old.value;
    throw e;
  }
}

// ---------- tasks ----------

// Google Reminders moved into Google Tasks in 2023, so this covers both.
export function googleTasks(user, max = 30) {
  return recent(user, "tasks", "all", 60e3, async (token) => {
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
  });
}

// ---------- drive ----------

const FOLDER = "application/vnd.google-apps.folder";
const quote = (s) => `'${String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
export const cleanName = (name) => name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_-]+/g, " ");

// All images directly in a folder, newest first. fields: what to read of each file.
export async function listImages(token, folderId, fields, max = 5000) {
  const q = encodeURIComponent(`${quote(folderId)} in parents and mimeType contains 'image/' and trashed=false`);
  const out = [];
  let page = "";
  do {
    const j = await gget(token, `${DRIVE}?q=${q}&fields=${encodeURIComponent(`nextPageToken,files(${fields})`)}&pageSize=1000&orderBy=${encodeURIComponent("createdTime desc")}${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`);
    out.push(...(j.files || []));
    page = j.nextPageToken || "";
  } while (page && out.length < max);
  return out;
}

// The person's folders, for the picker in Settings. search: part of a name.
export function driveFolders(user, search = "") {
  return withToken(user, "drive", async (token) => {
    const q = `mimeType='${FOLDER}' and trashed=false${search ? ` and name contains ${quote(search)}` : ""}`;
    const j = await gget(token, `${DRIVE}?q=${encodeURIComponent(q)}&fields=${encodeURIComponent("files(id,name)")}&pageSize=100&orderBy=${encodeURIComponent("modifiedTime desc")}`);
    return (j.files || []).map((f) => ({ id: f.id, name: f.name }));
  });
}

// { id, name } if this is a folder the person can open, else null.
export function driveFolder(user, id) {
  return withToken(user, "drive", async (token) => {
    try {
      const f = await gget(token, `${DRIVE}/${encodeURIComponent(id)}?fields=id,name,mimeType,trashed`);
      return f.mimeType === FOLDER && !f.trashed ? { id: f.id, name: f.name } : null;
    } catch (e) { if (e.status === 404) return null; throw e; }
  });
}

// The folder people used before they could choose one.
export function folderNamed(user, name) {
  return withToken(user, "drive", async (token) => {
    const q = `name=${quote(name)} and mimeType='${FOLDER}' and trashed=false`;
    const f = ((await gget(token, `${DRIVE}?q=${encodeURIComponent(q)}&fields=${encodeURIComponent("files(id,name)")}&pageSize=1&orderBy=${encodeURIComponent("modifiedTime desc")}`)).files || [])[0];
    return f ? { id: f.id, name: f.name } : null;
  });
}

// [[id, name], ...] of the images in the chosen folder.
export function driveImages(user, folderId) {
  return recent(user, "drive", folderId, 10 * 60e3, async (token) => {
    const items = (await listImages(token, folderId, "id,name")).map((f) => [f.id, cleanName(f.name)]);
    // An empty answer can also mean the folder is gone: Google doesn't say so when listing.
    if (!items.length && (await gget(token, `${DRIVE}/${encodeURIComponent(folderId)}?fields=trashed`)).trashed) {
      throw Object.assign(new GoogleError("the folder is in the bin"), { status: 404 });
    }
    return items;
  });
}

// Drive makes the thumbnail, so HEIC or WebP originals still work in old browsers.
export async function thumbnail(token, link, size) {
  const res = await fetch(link.replace(/=s\d+$/, `=s${size}`), {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`thumbnail ${res.status}`);
  return res;
}

// One image, 800 px on the long side, only if it is in the folder the person chose.
export function driveThumbnail(user, folderId, id) {
  return withToken(user, "drive", async (token) => {
    const meta = await gget(token, `${DRIVE}/${encodeURIComponent(id)}?fields=thumbnailLink,parents`);
    if (!(meta.parents || []).includes(folderId)) throw new Error("not in the chosen folder");
    if (!meta.thumbnailLink) throw new Error("no thumbnail");
    return thumbnail(token, meta.thumbnailLink, 800);
  });
}
