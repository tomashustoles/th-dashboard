// My folder: images from the person's own Google Drive folder. Never cached for anyone else.

import { driveImages } from "../google.mjs";

export const mine = {
  async load({ user, settings }) {
    if (!settings.folder) throw new Error("no folder chosen");
    const items = await driveImages(user, settings.folder.id);
    return {
      source: "mine", label: "Inspiration", fit: "contain", rotate: true,
      // Can be thousands: send the id and the name, the page adds the prefix.
      prefix: "api/insp-image?id=", items: items.map(([src, title]) => ({ src, title })),
    };
  },
};
