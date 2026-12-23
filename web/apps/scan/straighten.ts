import { integral, shrinkGray, type Gray, type Rgba } from "./gray";
import type { Quad } from "./page-edges";

/** Width divided by height of the real sheet, worked out from how the camera saw it. */
export function sheetRatio(q: Quad, w: number, h: number): number {
  const p = q.map((c) => ({ x: c.x * w, y: c.y * h }));
  const len = (a: number, b: number) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y);
  const plain = Math.max(len(0, 1), len(3, 2)) / Math.max(len(0, 3), len(1, 2));
  // Seen straight on, or turned only: nothing to correct.
  if (Math.abs(q[0].x + q[2].x - q[1].x - q[3].x) < 1e-6 && Math.abs(q[0].y + q[2].y - q[1].y - q[3].y) < 1e-6) return plain;
  // Zhang and He, "Whiteboard scanning and image enhancement": the four corners also tell the focal length.
  const [m1, m2, m4, m3] = p.map((c) => [c.x - w / 2, c.y - h / 2, 1]);
  const cr = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const k2 = dot(cr(m1, m4), m3) / dot(cr(m2, m4), m3), k3 = dot(cr(m1, m4), m2) / dot(cr(m3, m4), m2);
  const n2 = m2.map((v, i) => k2 * v - m1[i]), n3 = m3.map((v, i) => k3 * v - m1[i]);
  let ratio = plain;
  if (Math.abs(n2[2]) > 0.02 || Math.abs(n3[2]) > 0.02) {
    const f2 = -(n2[0] * n3[0] + n2[1] * n3[1]) / (n2[2] * n3[2]);
    const size = (n: number[]) => Math.hypot(n[0], n[1], n[2] * Math.sqrt(f2));
    // Only a believable camera counts, otherwise small errors in the corners distort everything.
    if (f2 > (Math.max(w, h) * 0.5) ** 2 && f2 < (Math.max(w, h) * 6) ** 2) ratio = size(n2) / size(n3);
  }
  if (!(ratio > plain * 0.6 && ratio < plain * 1.7)) ratio = plain;
  for (const a4 of [Math.SQRT1_2, Math.SQRT2]) if (Math.abs(ratio / a4 - 1) < 0.07) return a4;
  return ratio;
}

/** Size of the straightened page in pixels, without inventing detail the photo does not have. */
export function sheetSize(q: Quad, w: number, h: number, longSide: number) {
  const p = q.map((c) => ({ x: c.x * w, y: c.y * h }));
  const len = (a: number, b: number) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y);
  const ratio = sheetRatio(q, w, h);
  let hh = Math.max(len(0, 3), len(1, 2), Math.max(len(0, 1), len(3, 2)) / ratio);
  hh *= Math.min(1, longSide / Math.max(hh, hh * ratio));
  return { w: Math.max(8, Math.round(hh * ratio)), h: Math.max(8, Math.round(hh)) };
}

/** How a flat page lies in the picture when its corners are seen at these places. */
function across([a, b, c, d]: Quad) {
  const dx1 = b.x - c.x, dx2 = d.x - c.x, sx = a.x - b.x + c.x - d.x;
  const dy1 = b.y - c.y, dy2 = d.y - c.y, sy = a.y - b.y + c.y - d.y;
  const det = dx1 * dy2 - dx2 * dy1 || 1;
  const g = (sx * dy2 - dx2 * sy) / det, i = (dx1 * sy - sx * dy1) / det;
  return { g, i, xu: b.x - a.x + g * b.x, xv: d.x - a.x + i * d.x, yu: b.y - a.y + g * b.y, yv: d.y - a.y + i * d.y };
}

/** Pulls the four corners straight into a w × h page. */
export function warp(src: Rgba, q: Quad, w: number, h: number): Rgba {
  const at = q.map((p) => ({ x: p.x * (src.w - 1), y: p.y * (src.h - 1) })) as Quad;
  const [a] = at, { g, i, xu: m0, xv: m1, yu: m3, yv: m4 } = across(at);
  const out = new Uint8ClampedArray(w * h * 4);
  const s = src.d, W = src.w;
  for (let y = 0, k = 0; y < h; y++) {
    const v = h > 1 ? y / (h - 1) : 0;
    for (let x = 0; x < w; x++, k += 4) {
      const u = w > 1 ? x / (w - 1) : 0;
      const z = g * u + i * v + 1;
      const fx = Math.min(W - 1.001, Math.max(0, (m0 * u + m1 * v + a.x) / z)), fy = Math.min(src.h - 1.001, Math.max(0, (m3 * u + m4 * v + a.y) / z));
      const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
      const n = (y0 * W + x0) * 4, r = n + (x0 + 1 < W ? 4 : 0), dn = y0 + 1 < src.h ? W * 4 : 0;
      const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      out[k] = s[n] * w00 + s[r] * w10 + s[n + dn] * w01 + s[r + dn] * w11;
      out[k + 1] = s[n + 1] * w00 + s[r + 1] * w10 + s[n + dn + 1] * w01 + s[r + dn + 1] * w11;
      out[k + 2] = s[n + 2] * w00 + s[r + 2] * w10 + s[n + dn + 2] * w01 + s[r + dn + 2] * w11;
      out[k + 3] = 255;
    }
  }
  return { d: out, w, h };
}

/** Degrees the lines of text lean, between -6 and 6. Upright lines give the sharpest rows of ink. */
export function lean(src: Gray): number {
  const g = shrinkGray(src, 900);
  const ink = inkOf(g);
  const xs: number[] = [], ys: number[] = [];
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (ink[y * g.w + x]) {
    xs.push(x);
    ys.push(y);
  }
  if (xs.length < 200) return 0;
  const score = (deg: number) => {
    const t = Math.tan((deg * Math.PI) / 180);
    const rows = new Float64Array(g.h + g.w);
    const off = Math.ceil(g.w * 0.11);
    for (let i = 0; i < xs.length; i++) rows[Math.round(ys[i] - xs[i] * t) + off]++;
    let s = 0;
    for (let i = 1; i < rows.length; i++) s += (rows[i] - rows[i - 1]) ** 2;
    return s;
  };
  let best = 0, top = score(0);
  const straight = top;
  for (const [from, to, step] of [[-6, 6, 0.5], [-0.4, 0.4, 0.1]]) {
    const mid = step === 0.1 ? best : 0;
    for (let a = from; a <= to + 1e-9; a += step) {
      const s = score(mid + a);
      if (s > top) {
        top = s;
        best = mid + a;
      }
    }
  }
  // The very end of the range means the page has no clear rows at all.
  return top > straight * 1.05 && Math.abs(best) < 5.9 ? Math.round(best * 10) / 10 : 0;
}

/** Do the rows of text run from top to bottom, as on a page that lies on its side? */
export function lies(src: Gray): boolean {
  const g = shrinkGray(src, 900), ink = inkOf(g);
  const rows = new Float64Array(g.h), cols = new Float64Array(g.w);
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (ink[y * g.w + x]) {
    rows[y]++;
    cols[x]++;
  }
  const rough = (a: Float64Array, len: number) => a.reduce((s, v, i) => (i ? s + ((v - a[i - 1]) / len) ** 2 : 0), 0) / a.length;
  return rough(cols, g.h) > rough(rows, g.w) * 1.3;
}

/** The corners that turn a leaning page upright. */
export function leaningQuad(deg: number, w: number, h: number): Quad {
  const t = (deg * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  const at = (x: number, y: number) => ({ x: (w / 2 + (x - w / 2) * c - (y - h / 2) * s) / w, y: (h / 2 + (x - w / 2) * s + (y - h / 2) * c) / h });
  return [at(0, 0), at(w, 0), at(w, h), at(0, h)];
}

/** The place in the picture that belongs to a place on the straightened page, both as parts (0 to 1). */
export const placeIn = (q: Quad, u: number, v: number) => {
  const m = across(q), z = m.g * u + m.i * v + 1;
  return { x: (m.xu * u + m.xv * v + q[0].x) / z, y: (m.yu * u + m.yv * v + q[0].y) / z };
};

/** A quarter turn clockwise, as often as asked. */
export function turned(p: Rgba, times: number): Rgba {
  const n = ((times % 4) + 4) % 4;
  if (!n) return p;
  const from = new Uint32Array(p.d.buffer, p.d.byteOffset, p.w * p.h);
  const [w, h] = n % 2 ? [p.h, p.w] : [p.w, p.h];
  const to = new Uint32Array(w * h);
  for (let y = 0, k = 0; y < p.h; y++) for (let x = 0; x < p.w; x++, k++) to[n === 1 ? x * w + (w - 1 - y) : n === 2 ? to.length - 1 - k : (h - 1 - x) * w + y] = from[k];
  return { d: new Uint8ClampedArray(to.buffer), w, h };
}

/** Marks what is clearly darker than the paper around it. */
export function inkOf(g: Gray, r = Math.max(6, Math.round(Math.max(g.w, g.h) / 60)), part = 0.82): Uint8Array {
  const s = integral(g), W = g.w + 1;
  const out = new Uint8Array(g.d.length);
  for (let y = 0; y < g.h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(g.h, y + r + 1);
    for (let x = 0; x < g.w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(g.w, x + r + 1);
      const mean = (s[y1 * W + x1] - s[y0 * W + x1] - s[y1 * W + x0] + s[y0 * W + x0]) / ((y1 - y0) * (x1 - x0));
      const v = g.d[y * g.w + x];
      if (v < mean * part && mean - v > 14) out[y * g.w + x] = 1;
    }
  }
  return out;
}
