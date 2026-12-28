// The very last resort: photos that come with the site (public/fallback, see CREDITS.txt there).

export const BUNDLED = [
  { file: "PLACEHOLDER.jpg", alt: "x", by: "x" },
];

export function bundled(date) {
  const day = Math.floor(Date.parse(date) / 864e5), p = BUNDLED[day % BUNDLED.length];
  return { source: "photos", label: "Photo", fit: "cover", rotate: false, items: [{ via: "", viaUrl: "", ...p, src: `fallback/${p.file}` }] };
}
