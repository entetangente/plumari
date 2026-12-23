import type { Gray } from "./gray";
import { inkOf } from "./straighten";

/** Drawn lines of a straight page in pixels, as in the lines of a table. */
export type Stroke = { x0: number; x1: number; y0: number; y1: number };

function along(ink: Uint8Array, w: number, h: number, min: number): Stroke[] {
  // Keep only long unbroken runs of ink, then join runs that touch into one line.
  const id = new Int32Array(w * h);
  const parts: (Stroke & { up: number; n: number })[] = [];
  const root = (i: number): number => (parts[i].up === i ? i : (parts[i].up = root(parts[i].up)));
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (!ink[y * w + x]) {
        x++;
        continue;
      }
      let e = x, gap = 0;
      for (let k = x; k < w && gap <= 1; k++) {
        if (ink[y * w + k]) {
          e = k;
          gap = 0;
        } else gap++;
      }
      if (e - x + 1 >= min) {
        const me = parts.length;
        parts.push({ x0: x, x1: e, y0: y, y1: y, up: me, n: e - x + 1 });
        for (let k = x; k <= e; k++) {
          id[y * w + k] = me + 1;
          for (const up of [y > 0 ? id[(y - 1) * w + k] : 0, y > 1 ? id[(y - 2) * w + k] : 0]) if (up) {
            const a = root(up - 1), b = root(me);
            if (a === b) continue;
            const [p, q] = [parts[a], parts[b]];
            Object.assign(p, { x0: Math.min(p.x0, q.x0), x1: Math.max(p.x1, q.x1), y0: Math.min(p.y0, q.y0), y1: Math.max(p.y1, q.y1), n: p.n + q.n });
            q.up = a;
          }
        }
      }
      x = e + 2;
    }
  }
  return parts.filter((p, i) => p.up === i && p.y1 - p.y0 <= 5 + (p.x1 - p.x0) * 0.015 && p.n / (p.x1 - p.x0 + 1) <= 7).map(({ x0, x1, y0, y1 }) => ({ x0, x1, y0, y1 }));
}

/** Expects about 1600 pixels on the long side. */
export function strokes(g: Gray): Stroke[] {
  const ink = inkOf(g, 12, 0.88);
  const min = Math.round(Math.max(g.w, g.h) * 0.022);
  const turned = new Uint8Array(ink.length);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) turned[x * g.h + y] = ink[y * g.w + x];
  return [...along(ink, g.w, g.h, min), ...along(turned, g.h, g.w, min).map((s) => ({ x0: s.y0, x1: s.y1, y0: s.x0, y1: s.x1 }))];
}
