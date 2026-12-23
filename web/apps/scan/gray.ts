/** Small picture helpers on plain arrays, so they run in a worker, in the browser and in tests alike. */
export type Gray = { d: Uint8Array; w: number; h: number };
export type Rgba = { d: Uint8ClampedArray; w: number; h: number };

export function toGray(p: Rgba): Gray {
  const d = new Uint8Array(p.w * p.h);
  for (let i = 0, k = 0; i < d.length; i++, k += 4) d[i] = (p.d[k] * 77 + p.d[k + 1] * 150 + p.d[k + 2] * 29) >> 8;
  return { d, w: p.w, h: p.h };
}

/** Average over boxes, so thin print does not vanish or flicker. */
export function shrinkGray(g: Gray, longSide: number): Gray {
  const k = Math.max(g.w, g.h) / longSide;
  if (k <= 1) return g;
  const w = Math.max(1, Math.round(g.w / k)), h = Math.max(1, Math.round(g.h / k));
  const d = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor((y * g.h) / h), y1 = Math.max(y0 + 1, Math.floor(((y + 1) * g.h) / h));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor((x * g.w) / w), x1 = Math.max(x0 + 1, Math.floor(((x + 1) * g.w) / w));
      let s = 0;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) s += g.d[j * g.w + i];
      d[y * w + x] = s / ((y1 - y0) * (x1 - x0));
    }
  }
  return { d, w, h };
}

/** Sums over any box in four steps. */
export function integral(g: Gray): Float64Array {
  const W = g.w + 1;
  const s = new Float64Array(W * (g.h + 1));
  for (let y = 0; y < g.h; y++) {
    let row = 0;
    for (let x = 0; x < g.w; x++) {
      row += g.d[y * g.w + x];
      s[(y + 1) * W + x + 1] = s[y * W + x + 1] + row;
    }
  }
  return s;
}

export function blur(g: Gray, r: number): Gray {
  const s = integral(g), W = g.w + 1;
  const d = new Uint8Array(g.d.length);
  for (let y = 0; y < g.h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(g.h, y + r + 1);
    for (let x = 0; x < g.w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(g.w, x + r + 1);
      d[y * g.w + x] = (s[y1 * W + x1] - s[y0 * W + x1] - s[y1 * W + x0] + s[y0 * W + x0]) / ((y1 - y0) * (x1 - x0));
    }
  }
  return { ...g, d };
}
