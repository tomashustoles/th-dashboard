// GET /api/insp-image?id=<Drive file id>
// Streams a thumbnail of one of the signed-in person's Drive images.

import { currentUser } from "../../lib/auth.mjs";
import { driveThumbnail } from "../../lib/google.mjs";

export default async (req) => {
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^[\w-]{10,}$/.test(id)) return new Response("Bad id", { status: 400 });
  const user = await currentUser(req);
  if (!user) return new Response("Sign in first", { status: 401 });
  try {
    const res = await driveThumbnail(user, id);
    return new Response(res.body, {
      headers: {
        "Content-Type": res.headers.get("content-type") || "image/jpeg",
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch (e) {
    return new Response("Not available", { status: 404 });
  }
};

export const config = { path: "/api/insp-image" };
