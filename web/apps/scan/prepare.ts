import { clean, type Look } from "./clean";
import { shrinkGray, toGray, type Gray, type Rgba } from "./gray";
import { findPage, FULL, type Quad } from "./page-edges";
import { strokes, type Stroke } from "./rules";
import { lean, lies, leaningQuad, sheetSize, turned, warp } from "./straighten";
import { isScreen } from "./written";

/** Long side of the picture the recognition works on, about 300 dots per inch for A4. */
export const READ_SIDE = 3300;
/** Smaller pictures are read at twice their size, otherwise small type is only a few pixels high. */
const SMALL = 1900;

export type Wish = { quad: Quad | "find" | "lean"; turn: number; look: Look | "auto" };
export type Sheet = { quad: Quad; look: Look; page: Rgba; read: Gray; lines: Stroke[]; ink: boolean; /** the rows of text seem to run downwards */ lies: boolean };

/** Is everything outside these corners clearly darker than what is inside? */
function standsOut(g: Gray, q: Quad): boolean {
  const sum = [0, 0], n = [0, 0];
  for (let y = 0; y < g.h; y += 3) for (let x = 0; x < g.w; x += 3) {
    const [u, v] = [x / g.w, y / g.h];
    const i = q.every((a, k) => ((b) => (b.x - a.x) * (v - a.y) - (b.y - a.y) * (u - a.x) >= 0)(q[(k + 1) % 4])) ? 1 : 0;
    sum[i] += g.d[y * g.w + x];
    n[i]++;
  }
  return n[0] > (n[0] + n[1]) * 0.04 && sum[0] / n[0] < (sum[1] / n[1]) * 0.75;
}

/** From a photo or a scanned page to an upright sheet, a clean picture to read, and its drawn lines. */
export function prepare(src: Rgba, wish: Wish): Sheet {
  const g = toGray(src);
  // Pages of a PDF are drawn larger than their picture, which makes any photo look as even as a screenshot.
  const screen = wish.quad !== "lean" && isScreen(g);
  const look = wish.look === "auto" ? (screen ? "photo" : "page") : wish.look;
  let quad: Quad = wish.quad === "find" || wish.quad === "lean" ? FULL : wish.quad;
  if (!screen && typeof wish.quad === "string") {
    const small = shrinkGray(g, 1200), found = findPage(small);
    // In a scanned PDF a light box may only be part of the page. A sheet has something darker all around it.
    const page = found && (wish.quad === "find" || standsOut(small, found)) ? found : null;
    const deg = page ? 0 : lean(g);
    if (page) quad = page;
    else if (Math.abs(deg) >= 0.3) quad = leaningQuad(deg, src.w, src.h);
  }
  const size = sheetSize(quad, src.w, src.h, READ_SIDE);
  const up = Math.max(size.w, size.h) < SMALL ? 2 : 1;
  const flat = quad === FULL && up === 1 && size.w === src.w && size.h === src.h ? src : warp(src, quad, size.w * up, size.h * up);
  const upright = turned(flat, wish.turn);
  const page = clean(upright, look);
  const read = toGray(screen ? upright : look === "page" ? page : clean(upright, "page"));
  const small = shrinkGray(read, 1600), k = read.w / small.w;
  const lines = strokes(small).map((s) => ({ x0: s.x0 * k, x1: (s.x1 + 1) * k, y0: s.y0 * k, y1: (s.y1 + 1) * k }));
  let dark = 0;
  for (let i = 0; i < small.d.length; i++) if (small.d[i] < 150) dark++;
  return { quad, look, page, read, lines, lies: lies(small), ink: screen || dark > small.d.length * 0.0004 };
}
