import { contrast, oklchToRgb, parseColor, rgbToHsl, rgbToOklch, toHex, type RGB } from "@/lib/color";

const r = (n: number, d = 0) => +n.toFixed(d);
const inGamut = ({ r: R, g, b }: RGB) => [R, g, b].every((v) => v >= -0.5 && v <= 255.5);

/** OKLCH colour clipped into sRGB by lowering chroma until it fits. */
export function fromOklch(l: number, c: number, h: number): RGB {
  let lo = 0, hi = c;
  if (inGamut(oklchToRgb(l, c, h))) return oklchToRgb(l, c, h);
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToRgb(l, mid, h))) lo = mid;
    else hi = mid;
  }
  return oklchToRgb(l, lo, h);
}

export function formats(c: RGB) {
  const hsl = rgbToHsl(c);
  const ok = rgbToOklch(c);
  return [
    ["HEX", toHex(c)],
    ["RGB", `rgb(${r(c.r)} ${r(c.g)} ${r(c.b)})`],
    ["HSL", `hsl(${r(hsl.h)} ${r(hsl.s * 100)}% ${r(hsl.l * 100)}%)`],
    ["OKLCH", `oklch(${r(ok.l * 100, 1)}% ${r(ok.c, 3)} ${r(ok.h, 1)})`],
  ] as const;
}

/** A 50 to 950 scale around the colour, evenly spaced in perceived lightness (OKLCH). */
export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const L_AT: Record<(typeof STEPS)[number], number> = { 50: 0.975, 100: 0.945, 200: 0.89, 300: 0.81, 400: 0.71, 500: 0.62, 600: 0.54, 700: 0.46, 800: 0.38, 900: 0.31, 950: 0.24 };
export function scale(base: RGB) {
  const { l: bl, c, h } = rgbToOklch(base);
  // The colour itself takes the step closest to its lightness, so the scale contains it exactly.
  const own = STEPS.reduce((a, b) => (Math.abs(L_AT[b] - bl) < Math.abs(L_AT[a] - bl) ? b : a));
  return STEPS.map((s) => {
    if (s === own) return { step: s, hex: toHex(base) };
    const l = L_AT[s];
    // Chroma tapers towards white and black, as in hand-made palettes.
    const k = 1 - Math.abs(l - 0.6) * 1.1;
    return { step: s, hex: toHex(fromOklch(l, c * Math.max(0.25, k), h)) };
  });
}

export type Harmony = "complement" | "analogous" | "triad" | "split" | "tetrad" | "mono";
const OFFSETS: Record<Harmony, number[]> = { complement: [0, 180], analogous: [-30, 0, 30], triad: [0, 120, 240], split: [0, 150, 210], tetrad: [0, 90, 180, 270], mono: [0, 0, 0, 0] };
export function harmony(base: RGB, kind: Harmony) {
  const { l, c, h } = rgbToOklch(base);
  if (kind === "mono") return [0.9, 0.72, l, 0.4, 0.28].map((x) => toHex(fromOklch(x, c, h)));
  return OFFSETS[kind].map((o) => toHex(fromOklch(l, c, (h + o + 360) % 360)));
}

/** The closest colour to fg (same hue and chroma, other lightness) that reaches the target ratio on bg. */
export function fixContrast(fg: RGB, bg: RGB, target: number): RGB | null {
  if (contrast(fg, bg) >= target) return fg;
  const { l, c, h } = rgbToOklch(fg);
  let best: RGB | null = null;
  let dist = Infinity;
  for (const dir of [-1, 1]) {
    let lo = l, hi = dir < 0 ? 0 : 1;
    if (contrast(fromOklch(hi, c, h), bg) < target) continue;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (contrast(fromOklch(mid, c, h), bg) >= target) hi = mid;
      else lo = mid;
    }
    if (Math.abs(hi - l) < dist) {
      dist = Math.abs(hi - l);
      best = fromOklch(hi, c, h);
    }
  }
  return best;
}

/** APCA-style lightness contrast (Lc), a newer measure that weighs light and dark text differently. */
export function apca(text: RGB, bg: RGB) {
  const y = ({ r: R, g, b }: RGB) => 0.2126729 * (R / 255) ** 2.4 + 0.7151522 * (g / 255) ** 2.4 + 0.072175 * (b / 255) ** 2.4;
  const clampY = (v: number) => (v > 0.022 ? v : v + (0.022 - v) ** 1.414);
  const yt = clampY(y(text)), yb = clampY(y(bg));
  const lc = yb > yt ? (yb ** 0.56 - yt ** 0.57) * 1.14 : (yb ** 0.65 - yt ** 0.62) * 1.14;
  return Math.abs(lc) < 0.1 ? 0 : (lc > 0 ? lc - 0.027 : lc + 0.027) * 100;
}

/** Main colours of an image: small sample, k-means in RGB, biggest groups first. */
export async function extractPalette(blob: Blob, k = 6): Promise<{ hex: string; share: number }[]> {
  const bmp = await createImageBitmap(blob);
  const w = 72, h = Math.max(1, Math.round((bmp.height / bmp.width) * 72));
  const cv = new OffscreenCanvas(w, h);
  const ctx = cv.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const px: number[][] = [];
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) px.push([d[i], d[i + 1], d[i + 2]]);
  if (!px.length) return [];
  let cs = Array.from({ length: k }, (_, i) => px[Math.floor(((i + 0.5) / k) * px.length)].slice());
  let assign = new Array(px.length).fill(0);
  for (let it = 0; it < 12; it++) {
    assign = px.map((p) => {
      let bi = 0, bd = Infinity;
      cs.forEach((c, j) => {
        const dd = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (dd < bd) { bd = dd; bi = j; }
      });
      return bi;
    });
    cs = cs.map((c, j) => {
      const mine = px.filter((_, i) => assign[i] === j);
      return mine.length ? [0, 1, 2].map((x) => mine.reduce((a, p) => a + p[x], 0) / mine.length) : c;
    });
  }
  const counts = cs.map((_, j) => assign.filter((a) => a === j).length);
  const out = cs.map((c, j) => ({ hex: toHex({ r: c[0], g: c[1], b: c[2] }), share: counts[j] / px.length })).filter((x) => x.share > 0.01);
  const seen = new Set<string>();
  return out.sort((a, b) => b.share - a.share).filter((x) => !seen.has(x.hex) && seen.add(x.hex));
}

/** All colours written in a text (CSS, design tokens, a list). */
export function colorsIn(text: string) {
  const found = text.match(/#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})\b|rgba?\([^)]+\)|hsla?\([^)]+\)|oklch\([^)]+\)/gi) ?? [];
  const out: string[] = [];
  for (const f of found) {
    const c = parseColor(f);
    const hex = c && toHex(c);
    if (hex && !out.includes(hex)) out.push(hex);
  }
  return out;
}

const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "color";
export type ExportFmt = "css" | "scss" | "tailwind" | "json";
export function exportScale(name: string, steps: { step: number; hex: string }[], fmt: ExportFmt) {
  const n = slug(name);
  if (fmt === "css") return `:root {\n${steps.map((s) => `  --${n}-${s.step}: ${s.hex};`).join("\n")}\n}\n`;
  if (fmt === "scss") return steps.map((s) => `$${n}-${s.step}: ${s.hex};`).join("\n") + "\n";
  if (fmt === "tailwind") return `@theme {\n${steps.map((s) => `  --color-${n}-${s.step}: ${s.hex};`).join("\n")}\n}\n`;
  return JSON.stringify({ [n]: Object.fromEntries(steps.map((s) => [s.step, s.hex])) }, null, 2) + "\n";
}
export function exportList(name: string, list: string[], fmt: ExportFmt) {
  return exportScale(name, list.map((hex, i) => ({ step: i + 1, hex })), fmt);
}
export function swatchSvg(list: string[]) {
  const w = 120;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${list.length * w}" height="160" viewBox="0 0 ${list.length * w} 160">${list
    .map((h, i) => `<rect x="${i * w}" y="0" width="${w}" height="120" fill="${h}"/><text x="${i * w + 10}" y="145" font-family="sans-serif" font-size="14" fill="#17142B">${h}</text>`)
    .join("")}</svg>\n`;
}
