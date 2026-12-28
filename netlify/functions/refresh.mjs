// Every 15 minutes: copy new Design inspiration images, and have the photos of today and
// tomorrow ready. Photos are only fetched once per day and topic, however often this runs.

import { syncDesign } from "../../lib/inspiration/design.mjs";
import { preparePhotos } from "../../lib/inspiration/photos.mjs";

export default async () => {
  await Promise.all([
    syncDesign().catch((e) => console.log("design:", e.message)),
    preparePhotos().catch((e) => console.log("photos:", e.message)),
  ]);
  return new Response("ok");
};

export const config = { schedule: "*/15 * * * *" };
