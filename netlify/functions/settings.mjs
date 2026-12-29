// The Settings dialog and Customize. Signed in only, and never from a paired device,
// except GET /api/layout, which every page asks for before it shows its tiles.
//
// GET  /api/settings          everything the dialog shows
// POST /api/settings          any of { source, topic, folder, dismiss, ranges, layout, simple }, saved at once.
//                             Only a layout or only simple: the answer is just that
// GET  /api/layout            { signedIn, layout, simple, paired }
// GET  /api/drive-folders     ?q=part of a name: folders to choose from
// POST /api/disconnect        { service: "drive" | "tasks" }

import { currentUser, connection, disconnect, SERVICES } from "../../lib/auth.mjs";
import { layoutFor } from "../../lib/layout.mjs";
import { getLook, simpleFor } from "../../lib/simple.mjs";
import { getSettings, updateSettings, SettingsError } from "../../lib/settings.mjs";
import { driveFolders, driveImages } from "../../lib/google.mjs";
import { TOPICS, photoOf } from "../../lib/inspiration/photos.mjs";
import { designPreview } from "../../lib/inspiration/design.mjs";
import { bundled } from "../../lib/inspiration/bundled.mjs";
import { ymdIn } from "../../lib/sources.mjs";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store" } });

async function view(user, geo) {
  const s = await getSettings(user), date = ymdIn(geo?.timezone || "Europe/Prague");
  const quiet = (p) => p.catch(() => null);
  const [drive, tasks, photo, art] = await Promise.all([
    connection(user, "drive"), connection(user, "tasks"), quiet(photoOf(date, s.topic)), quiet(designPreview(date)),
  ]);
  const images = s.folder && drive.status === "ok" ? await quiet(driveImages(user, s.folder.id)) : null;
  // The list may just have found out that access is gone.
  const driveNow = drive.status === "ok" && !images ? await connection(user, "drive") : drive;
  return {
    simple: simpleFor(s),
    source: s.source, topic: s.topic, folder: s.folder && s.folder.name,
    topics: Object.entries(TOPICS).map(([id, t]) => ({ id, label: t.label })),
    // The chosen folder opens, but has no images directly in it.
    folderEmpty: !!images && !images.length,
    // none, ok, expired or off
    drive: driveNow.status, tasks: tasks.status,
    previews: {
      design: art,
      photos: photo ? photo.src : bundled(date).items[0].src,
      mine: images && images.length ? `api/insp-image?id=${encodeURIComponent(images[0][0])}` : null,
    },
  };
}

export default async (req, context) => {
  const url = new URL(req.url), path = url.pathname.replace(/\/+$/, ""), post = req.method === "POST";
  try {
    const user = await currentUser(req);
    if (path === "/api/layout" && !post) return json(user ? { signedIn: true, paired: user.paired, ...(await getLook(user)) } : { signedIn: false, layout: null });
    if (!user) return json({ error: "Sign in first" }, 401);
    if (user.paired) return json({ error: "Not on a paired device" }, 403);
    // A form on another site can't send JSON.
    if (post && !/^application\/json/i.test(req.headers.get("content-type") || "")) return json({ error: "Send JSON" }, 415);

    if (path === "/api/drive-folders" && !post) {
      return json({ folders: await driveFolders(user, (url.searchParams.get("q") || "").slice(0, 100)) });
    }
    if (path === "/api/settings" && !post) return json(await view(user, context?.geo));

    const body = post ? await req.json().catch(() => null) : null;
    if (!body || typeof body !== "object") return json({ error: "Not found" }, 404);
    if (path === "/api/disconnect") {
      if (!Object.hasOwn(SERVICES, body.service)) return json({ error: "Unknown service" }, 400);
      await disconnect(user, body.service);
      const now = await currentUser(req); // the old shared token may be gone
      return json(await view(now, context?.geo));
    }
    if (path === "/api/settings") {
      const saved = await updateSettings(user, body);
      if (Object.keys(body).join() === "layout") return json({ layout: layoutFor(saved) });
      if (Object.keys(body).join() === "simple") return json({ simple: simpleFor(saved) });
      return json(await view(user, context?.geo));
    }
    return json({ error: "Not found" }, 404);
  } catch (e) {
    if (e instanceof SettingsError) return json({ error: e.message }, 400);
    console.log("settings:", e.message);
    // access: the dialog offers Reconnect instead of trying again.
    return json({ error: e.access ? "Google needs you to connect again" : "Something went wrong", access: !!e.access }, e.access ? 409 : 500);
  }
};

export const config = { path: ["/api/settings", "/api/layout", "/api/drive-folders", "/api/disconnect"] };
