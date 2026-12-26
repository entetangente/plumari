import type { CatId } from "@/lib/catalog";

/**
 * The plumari bird: the tile of the category emblems (pointed top right corner, now the beak)
 * with an eye, and the six family colours as feathers in the wing.
 * Every feather is the tile itself, scaled down from the bottom left corner, so the wing
 * repeats the body. Drawn on a 100 x 100 grid.
 */
export const TILE = "M34 0H100V66A34 34 0 0 1 66 100H34A34 34 0 0 1 0 66V34A34 34 0 0 1 34 0Z";
/** Wing from outside to inside. */
export const WING: CatId[] = ["design", "calc", "everyday", "files", "dev", "text"];
/** Scale of each feather, outside to inside. */
export const WING_SCALE = [0.71, 0.622, 0.534, 0.446, 0.358, 0.27];
/** Below 40 px three feathers read better than six. */
export const SMALL: [CatId, number][] = [["design", 0.71], ["calc", 0.53], ["files", 0.35]];
export const EYE = { cx: 72.7, cy: 16, r: 5.8 };

/** Grows a feather from the bottom left corner of the tile. */
export const featherTransform = (s: number) => `translate(0 100) scale(${s}) translate(0 -100)`;

/** Light theme colours, for files that cannot follow the theme (favicon, app icons, OG image). */
export const BIRD_COLORS = { science: "#475569", body: "#5340D6", eye: "#FFFFFF", design: "#C0267A", calc: "#C2410C", everyday: "#3A721B", files: "#0D6F7E", dev: "#2F55D4", text: "#6D3FD0" } as const;

/** The same bird as a standalone SVG string in light colours, for favicon, app icons and the OG image. */
export function birdSvg({ feathers = 6, pad = 0, bg, lit }: { feathers?: 3 | 6; pad?: number; bg?: string; lit?: CatId } = {}) {
  const wing: [CatId, number][] = feathers === 6 ? WING.map((c, i) => [c, WING_SCALE[i]]) : SMALL;
  const v = 100 + pad * 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${v} ${v}">` +
    (bg ? `<rect x="${-pad}" y="${-pad}" width="${v}" height="${v}" fill="${bg}"/>` : "") +
    `<clipPath id="t"><path d="${TILE}"/></clipPath><path d="${TILE}" fill="${BIRD_COLORS.body}"/><g clip-path="url(#t)">` +
    wing.map(([c, s]) => `<path d="${TILE}" transform="${featherTransform(s)}" fill="${BIRD_COLORS[c]}"${lit && lit !== c ? ' opacity="0.22"' : ""}/>`).join("") +
    `</g><circle cx="${EYE.cx}" cy="${EYE.cy}" r="${EYE.r}" fill="#fff"/></svg>`
  );
}
