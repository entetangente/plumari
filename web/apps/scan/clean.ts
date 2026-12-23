import { blur, shrinkGray, toGray, type Gray, type Rgba } from "./gray";

/** photo: as taken; page: even white paper, colours stay; bw: only black and white. */
export type Look = "photo" | "page" | "bw";

/** Brightness of the bare paper, coarse: shadows and lamplight are in here, print is not. */
function paper(g: Gray): Gray {
  const s = shrinkGray(g, Math.max(24, Math.round(Math.max(g.w, g.h) / 12)));
  const r = Math.max(2, Math.round(Math.max(s.w, s.h) / 40));
  const max = (a: Gray, dx: number, dy: number): Gray => {
    const d = new Uint8Array(a.d.length);
    for (let y = 0; y < a.h; y++)
      for (let x = 0; x < a.w; x++) {
        let m = 0;
        for (let k = -r; k <= r; k++) {
          const v = a.d[Math.min(a.h - 1, Math.max(0, y + k * dy)) * a.w + Math.min(a.w - 1, Math.max(0, x + k * dx))];
          if (v > m) m = v;
        }
        d[y * a.w + x] = m;
      }
    return { ...a, d };
  };
  return blur(max(max(s, 1, 0), 0, 1), r);
}

/** How much the light colours white paper, as a factor for red, green and blue. */
function lamp(p: Rgba, bg: Gray): number[] {
  const sum = [0, 0, 0];
  let n = 0;
  const step = Math.max(1, Math.floor(p.d.length / 4 / 60_000));
  for (let i = 0; i < p.w * p.h; i += step) {
    const x = i % p.w, y = (i - x) / p.w;
    const [r, g, b] = [p.d[i * 4], p.d[i * 4 + 1], p.d[i * 4 + 2]];
    const v = (r * 77 + g * 150 + b * 29) >> 8;
    // Bare paper only: about as bright as its surroundings get.
    if (v < 60 || v < bg.d[Math.floor((y * bg.h) / p.h) * bg.w + Math.floor((x * bg.w) / p.w)] * 0.9) continue;
    sum[0] += r / v;
    sum[1] += g / v;
    sum[2] += b / v;
    n++;
  }
  // Paper that is really coloured keeps some of its colour.
  return sum.map((s) => (n ? Math.min(1.35, Math.max(0.8, n / s)) : 1));
}

export function clean(p: Rgba, look: Look): Rgba {
  if (look === "photo") return p;
  const g = toGray(p), bg = paper(g);
  const out = new Uint8ClampedArray(p.d.length);
  const tint = lamp(p, bg);
  const sx = bg.w / p.w, sy = bg.h / p.h;
  for (let y = 0, k = 0; y < p.h; y++) {
    const fy = Math.min(bg.h - 1, Math.max(0, (y + 0.5) * sy - 0.5)), y0 = fy | 0, y1 = Math.min(bg.h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < p.w; x++, k += 4) {
      const fx = Math.min(bg.w - 1, Math.max(0, (x + 0.5) * sx - 0.5)), x0 = fx | 0, x1 = Math.min(bg.w - 1, x0 + 1), tx = fx - x0;
      const b = (bg.d[y0 * bg.w + x0] * (1 - tx) + bg.d[y0 * bg.w + x1] * tx) * (1 - ty) + (bg.d[y1 * bg.w + x0] * (1 - tx) + bg.d[y1 * bg.w + x1] * tx) * ty;
      // Dark areas are pictures or solid colour, not paper in shadow: they are lifted only so far.
      const gain = 255 / Math.max(70, b * 0.94);
      if (look === "bw") out[k] = out[k + 1] = out[k + 2] = g.d[y * p.w + x] * gain < 160 ? 0 : 255;
      else for (let c = 0; c < 3; c++) out[k + c] = (p.d[k + c] * gain * tint[c] - 26) * 1.115;
      out[k + 3] = 255;
    }
  }
  return { d: out, w: p.w, h: p.h };
}
