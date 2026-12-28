// GET /api/insp-image?id=<Drive file id>
// Streams a thumbnail of one image from the signed-in person's chosen Drive folder.

import { currentUser } from "../../lib/auth.mjs";
import { driveThumbnail } from "../../lib/google.mjs";
import { getSettings } from "../../lib/settings.mjs";

// Private images are never kept, not by the browser either.
const headers = { "Cache-Control": "private, no-store" };

export default async (req) => {
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^[\w-]{10,}$/.test(id)) return new Response("Bad id", { status: 400, headers });
  try {
    const user = await currentUser(req);
    if (!user) return new Response("Sign in first", { status: 401, headers });
    const { folder } = await getSettings(user);
    if (!folder) return new Response("Not available", { status: 404, headers });
    const res = await driveThumbnail(user, folder.id, id);
    return new Response(res.body, { headers: { ...headers, "Content-Type": res.headers.get("content-type") || "image/jpeg" } });
  } catch (e) {
    console.log("image:", e.message);
    return new Response("Not available", { status: 404, headers });
  }
};

export const config = { path: "/api/insp-image" };
