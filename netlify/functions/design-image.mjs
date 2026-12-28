// GET /api/design-image?k=<key>
// One resized image of the Design inspiration collection, from our own copy.

import { store } from "../../lib/store.mjs";

export default async (req) => {
  const k = new URL(req.url).searchParams.get("k") || "";
  const hit = /^[0-9a-f]{32}$/.test(k) ? await store("design-images").getWithMetadata(k, { type: "arrayBuffer" }).catch(() => null) : null;
  if (!hit) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  // The key changes with the image, so a copy never goes stale.
  return new Response(hit.data, { headers: { "Content-Type": hit.metadata.type || "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
};

export const config = { path: "/api/design-image" };
