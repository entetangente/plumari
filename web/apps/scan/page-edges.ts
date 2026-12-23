import { blur, shrinkGray, type Gray } from "./gray";

/** Corners of a sheet as parts of the picture (0 to 1): top left, top right, bottom right, bottom left. */
export type Pt = { x: number; y: number };
export type Quad = [Pt, Pt, Pt, Pt];
export const FULL: Quad = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

const SIDE = 400;
const STEPS = 180;
/** A line as x·cos(a) + y·sin(a) = r. `edge` marks the border of the picture itself. */
type Ln = { a: number; r: number; votes: number; edge?: boolean };
const COS = Array.from({ length: STEPS }, (_, i) => Math.cos((i * Math.PI) / STEPS));
const SIN = Array.from({ length: STEPS }, (_, i) => Math.sin((i * Math.PI) / STEPS));

/** Straight edges: every strong pixel votes for the lines that fit the direction of its edge. */
function lines(g: Gray): Ln[] {
  const { w, h, d } = g;
  const R = Math.ceil(Math.hypot(w, h));
  const acc = new Float32Array(STEPS * (2 * R + 1));
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = d[i - w + 1] + 2 * d[i + 1] + d[i + w + 1] - d[i - w - 1] - 2 * d[i - 1] - d[i + w - 1];
      const gy = d[i + w - 1] + 2 * d[i + w] + d[i + w + 1] - d[i - w - 1] - 2 * d[i - w] - d[i - w + 1];
      const m = Math.hypot(gx, gy);
      if (m < 24) continue;
      let a = Math.round((Math.atan2(gy, gx) / Math.PI) * STEPS);
      if (a < 0) a += STEPS;
      const v = Math.min(m, 120) / 120 + 0.3;
      for (let k = -4; k <= 4; k++) {
        const t = (a + k + STEPS) % STEPS;
        acc[t * (2 * R + 1) + Math.round(x * COS[t] + y * SIN[t]) + R] += v;
      }
    }
  const out: Ln[] = [];
  // The strongest lines, each time without the ones that are almost the same.
  for (let n = 0; n < 26; n++) {
    let top = 0, at = -1;
    for (let i = 0; i < acc.length; i++) if (acc[i] > top) {
      top = acc[i];
      at = i;
    }
    if (at < 0 || top < Math.min(w, h) * 0.12) break;
    const t = Math.floor(at / (2 * R + 1)), r = (at % (2 * R + 1)) - R;
    out.push({ a: (t * Math.PI) / STEPS, r, votes: top });
    for (let k = -5; k <= 5; k++) {
      const u = t + k, turned = u < 0 || u >= STEPS;
      const tt = (u + STEPS) % STEPS, rr = turned ? -r : r;
      for (let j = -5; j <= 5; j++) if (Math.abs(rr + j) <= R) acc[tt * (2 * R + 1) + rr + j + R] = 0;
    }
  }
  return out;
}

const cross = (p: Ln, q: Ln): Pt | null => {
  const det = Math.cos(p.a) * Math.sin(q.a) - Math.sin(p.a) * Math.cos(q.a);
  if (Math.abs(det) < 0.2) return null;
  return { x: (p.r * Math.sin(q.a) - q.r * Math.sin(p.a)) / det, y: (q.r * Math.cos(p.a) - p.r * Math.cos(q.a)) / det };
};

/**
 * The sheet of paper in a photo, or null if none stands out. Four straight edges are tried in all
 * combinations; what counts is that all along each side the inside differs from the outside.
 */
export function findPage(src: Gray): Quad | null {
  const g = blur(shrinkGray(src, SIDE), 1);
  const { w, h, d } = g;
  const all = lines(g);
  const flat = all.filter((l) => Math.abs(Math.sin(l.a)) > Math.SQRT1_2), steep = all.filter((l) => Math.abs(Math.sin(l.a)) <= Math.SQRT1_2);
  flat.push({ a: Math.PI / 2, r: 0, votes: 0, edge: true }, { a: Math.PI / 2, r: h - 1, votes: 0, edge: true });
  steep.push({ a: 0, r: 0, votes: 0, edge: true }, { a: 0, r: w - 1, votes: 0, edge: true });
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : d[Math.floor(y) * w + Math.floor(x)]);
  /** How clearly paper starts at this side: share of places where the inside is lighter. */
  const side = (p: Pt, q: Pt, l: Ln) => {
    if (l.edge) return 0.45;
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (len < 20) return 0;
    const nx = -(q.y - p.y) / len, ny = (q.x - p.x) / len;
    let hit = 0, n = 0;
    const steps = Math.max(12, Math.round(len / 5));
    for (let i = 1; i < steps; i++) {
      const x = p.x + ((q.x - p.x) * i) / steps, y = p.y + ((q.y - p.y) * i) / steps;
      const a1 = at(x + nx * 3, y + ny * 3), a2 = at(x + nx * 7, y + ny * 7), b1 = at(x - nx * 3, y - ny * 3), b2 = at(x - nx * 7, y - ny * 7);
      if (a1 < 0 && b1 < 0) continue;
      n++;
      if (a1 < 0 || b1 < 0) hit += 0.3;
      else {
        const near = a1 - b1, far = a2 < 0 || b2 < 0 ? near : Math.max(a1, a2) - Math.max(b1, b2);
        if (near > 12 && far > 8) hit += 1;
        else if (near < -20 && far < -15) hit += 0.55;
      }
    }
    return n < steps * 0.4 ? 0 : hit / n;
  };
  const pairs = (ls: Ln[], along: "x" | "y") => {
    const mid = along === "y" ? w / 2 : h / 2;
    const pos = (l: Ln) => (along === "y" ? (l.r - mid * Math.cos(l.a)) / Math.sin(l.a) : (l.r - mid * Math.sin(l.a)) / Math.cos(l.a));
    const s = ls.map((l) => ({ l, p: pos(l) })).sort((a, b) => a.p - b.p);
    const min = (along === "y" ? h : w) * 0.2;
    return s.flatMap((a, i) => s.slice(i + 1).filter((b) => b.p - a.p >= min).map((b) => [a.l, b.l] as const));
  };
  let best: Pt[] | null = null, top = 0;
  const cols = pairs(steep, "x");
  for (const [t, b] of pairs(flat, "y"))
    for (const [l, r] of cols) {
      const edges = [t, r, b, l].filter((x) => x.edge).length;
      if (edges > 2) continue;
      const q = [cross(t, l), cross(t, r), cross(b, r), cross(b, l)];
      if (q.some((p) => !p || p.x < -w * 0.04 || p.y < -h * 0.04 || p.x > w * 1.04 || p.y > h * 1.04)) continue;
      const c = q as Pt[];
      let area = 0, bent = false;
      for (let i = 0; i < 4; i++) {
        const [p, n, m] = [c[i], c[(i + 1) % 4], c[(i + 2) % 4]];
        area += (p.x * n.y - n.x * p.y) / 2;
        const turn = (n.x - p.x) * (m.y - n.y) - (n.y - p.y) * (m.x - n.x);
        const cos = ((n.x - p.x) * (m.x - n.x) + (n.y - p.y) * (m.y - n.y)) / (Math.hypot(n.x - p.x, n.y - p.y) * Math.hypot(m.x - n.x, m.y - n.y) || 1);
        // A sheet seen at an angle keeps corners between about 50 and 130 degrees.
        if (turn <= 0 || Math.abs(cos) > 0.64) bent = true;
      }
      const part = area / (w * h);
      if (bent || part < 0.08) continue;
      const s = [side(c[0], c[1], t), side(c[1], c[2], r), side(c[2], c[3], b), side(c[3], c[0], l)];
      const low = Math.min(...s);
      if (low < 0.4) continue;
      const score = ((s[0] + s[1] + s[2] + s[3]) / 4) * 0.7 + low * 0.3 + Math.min(part, 0.7) * 0.25;
      if (score > top) {
        top = score;
        best = c;
      }
    }
  if (!best || top < 0.72) return null;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return best.map((p) => ({ x: clamp(p.x / w), y: clamp(p.y / h) })) as Quad;
}
