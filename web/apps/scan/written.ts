import { shrinkGray, type Gray } from "./gray";
import { inkOf } from "./straighten";

type Part = { x0: number; x1: number; y0: number; y1: number; n: number };

/** Connected specks of ink. */
function parts(ink: Uint8Array, w: number, h: number): Part[] {
  const seen = new Uint8Array(ink);
  const out: Part[] = [];
  const stack: number[] = [];
  for (let i = 0; i < seen.length; i++) {
    if (!seen[i]) continue;
    const p: Part = { x0: w, x1: 0, y0: h, y1: 0, n: 0 };
    stack.push(i);
    seen[i] = 0;
    while (stack.length) {
      const k = stack.pop()!, x = k % w, y = (k - x) / w;
      p.n++;
      if (x < p.x0) p.x0 = x;
      if (x > p.x1) p.x1 = x;
      if (y < p.y0) p.y0 = y;
      if (y > p.y1) p.y1 = y;
      for (const [q, ok] of [[k - 1, x > 0], [k + 1, x < w - 1], [k - w, y > 0], [k + w, y < h - 1]] as const) if (ok && seen[q]) {
        seen[q] = 0;
        stack.push(q);
      }
    }
    out.push(p);
  }
  return out;
}

/**
 * Does this picture show written text? Letters stand close together in rows of equal height, which
 * leaves, stones or windows hardly ever do. Quick enough to run on every picture that is dropped.
 * Returns how many characters stand in such rows.
 */
export function letters(src: Gray): number {
  const g = shrinkGray(src, 1500);
  const flip = { ...g, d: g.d.map((v) => 255 - v) };
  // Light text on a dark ground counts too, as in many screenshots.
  return Math.max(...[g, flip].map((p) => {
    const all = parts(inkOf(p, 14, 0.8), p.w, p.h).filter((c) => {
      const w = c.x1 - c.x0 + 1, h = c.y1 - c.y0 + 1;
      return h >= 6 && h <= 70 && w <= h * 6 && w >= h * 0.12 && c.n >= w * h * 0.12 && c.n <= w * h * 0.92;
    }).sort((a, b) => a.x0 - b.x0);
    const next = new Map<number, Part[]>();
    for (const c of all) {
      const key = c.y1 >> 4;
      if (!next.has(key)) next.set(key, []);
      next.get(key)!.push(c);
    }
    const used = new Set<Part>();
    let count = 0;
    for (const c of all) {
      if (used.has(c)) continue;
      const row = [c];
      for (let last = c; ; ) {
        const h = last.y1 - last.y0 + 1;
        let best: Part | null = null;
        for (let k = (last.y1 >> 4) - 1; k <= (last.y1 >> 4) + 1; k++)
          for (const q of next.get(k) ?? []) {
            if (q.x0 <= last.x0 || q === last || used.has(q)) continue;
            const gap = q.x0 - last.x1, qh = q.y1 - q.y0 + 1;
            if (gap > h * 1.3 || gap < -h * 0.3) continue;
            if (Math.abs(q.y1 - last.y1) > Math.max(2, h * 0.22) || qh > h * 1.7 || qh < h * 0.55) continue;
            if (!best || q.x0 < best.x0) best = q;
          }
        if (!best) break;
        row.push(best);
        used.add(best);
        last = best;
      }
      if (row.length >= 6) count += row.length;
    }
    return count;
  }));
}

/** Enough letters to offer reading them; a sheet of paper in the picture makes fewer enough. */
export const isWritten = (count: number, sheet: boolean) => count >= (sheet ? 40 : 90);

/** Screenshots and drawings have large even areas, a camera never delivers that. */
export function isScreen(g: Gray): boolean {
  let same = 0;
  for (let i = 1; i < g.d.length; i += 3) if (g.d[i] === g.d[i - 1]) same++;
  return same / (g.d.length / 3) > 0.7;
}
