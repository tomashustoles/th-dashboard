// The very last resort: photos that come with the site (public/fallback, see CREDITS.txt there).

export const BUNDLED = [
  { file: "canyon.jpg", alt: "Curved sandstone walls of a canyon under a blue sky", by: "Ashim D’Silva", byUrl: "https://unsplash.com/photos/WeYamle9fDM" },
  { file: "ridges.jpg", alt: "Snowy granite peaks above autumn larches", by: "Benjamin Voros", byUrl: "https://unsplash.com/photos/yrwpJwDNSHE" },
  { file: "orbit.jpg", alt: "A spacecraft above a desert coast, seen from orbit", by: "SpaceX", byUrl: "https://unsplash.com/photos/VBNb52J8Trk" },
  { file: "pier.jpg", alt: "A wooden pier on a calm lake after sunset", by: "Paul Carmona", byUrl: "https://unsplash.com/photos/ces8_Bo7bhQ" },
  { file: "ferns.jpg", alt: "Green ferns in dark undergrowth", by: "Nick Cooper", byUrl: "https://unsplash.com/photos/_1UF_3TlKcQ" },
];

export function bundled(date) {
  const day = Math.floor(Date.parse(date) / 864e5), p = BUNDLED[day % BUNDLED.length];
  return { source: "photos", label: "Photo", fit: "cover", rotate: false, items: [{ ...p, via: "Unsplash", viaUrl: "https://unsplash.com/", src: `fallback/${p.file}` }] };
}
