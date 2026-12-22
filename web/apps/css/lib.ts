/** Pure CSS helpers: read existing values into editable state and write them back. */
export type Stop = { color: string; at: number };
export type Gradient = { kind: "linear" | "radial" | "conic"; angle: number; space: "srgb" | "oklch" | "oklab"; stops: Stop[] };
export type Layer = { x: number; y: number; blur: number; spread: number; color: string; alpha: number; inset: boolean };
export type Ease = { kind: "bezier" | "spring"; p: [number, number, number, number]; ms: number; bounce: number };
export type TypeScale = { vw: [number, number]; base: [number, number]; ratio: [number, number]; up: number; down: number; unit: "rem" | "px" };
export type Radius = { h: [number, number, number, number]; v: [number, number, number, number]; unit: "px" | "%"; split: boolean };

export const num = (n: number, d = 3) => String(+n.toFixed(d));

/** Split at a separator that is not inside brackets. */
export function splitTop(s: string, sep: "," | " "): string[] {
  const out: string[] = [];
  let depth = 0, cur = "";
  for (const c of s) {
    if (c === "(") depth++;
    if (c === ")") depth--;
    if (depth === 0 && (sep === " " ? /\s/.test(c) : c === sep)) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  return cur.trim() ? [...out, cur.trim()] : out;
}

/** Any CSS colour to #rrggbb and alpha, read back from a canvas pixel. */
let probe: CanvasRenderingContext2D | null = null;
export function toHex(color: string): { hex: string; alpha: number } | null {
  if (typeof document === "undefined" || !CSS.supports("color", color)) return null;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color);
  if (m) return { hex: `#${m[1].length === 3 ? [...m[1]].map((x) => x + x).join("") : m[1]}`.toLowerCase(), alpha: 1 };
  if (!probe) {
    const c = document.createElement("canvas");
    c.width = c.height = 1;
    probe = c.getContext("2d", { willReadFrequently: true })!;
  }
  // Transparent colours lose their tone in the canvas, so the alpha is read on its own first.
  const alphaIn = /^(?:rgba?|hsla?|oklch|oklab|lch|lab)\(.*?(?:\/\s*|,\s*(?=[\d.]+%?\)$))([\d.]+)(%?)\)$/i.exec(color);
  const hasAlpha = alphaIn && (color.includes("/") || splitTop(color.slice(color.indexOf("(") + 1, -1), ",").length === 4);
  const alpha = hasAlpha ? Math.min(1, +alphaIn[1] / (alphaIn[2] ? 100 : 1)) : /^#([0-9a-f]{4}|[0-9a-f]{8})$/i.test(color) ? parseInt(color.length === 5 ? color[4] + color[4] : color.slice(7), 16) / 255 : color === "transparent" ? 0 : 1;
  const solid = hasAlpha ? color.replace(/(\s*\/\s*|,\s*)[\d.]+%?\)$/, ")") : /^#([0-9a-f]{4}|[0-9a-f]{8})$/i.test(color) ? color.slice(0, color.length === 5 ? 4 : 7) : color;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = solid;
  probe.fillRect(0, 0, 1, 1);
  const d = probe.getImageData(0, 0, 1, 1).data;
  return { hex: `#${[...d.slice(0, 3)].map((x) => x.toString(16).padStart(2, "0")).join("")}`, alpha: +alpha.toFixed(3) };
}
export function withAlpha(hex: string, a: number) {
  if (a >= 1) return hex;
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${n >> 16} ${(n >> 8) & 255} ${n & 255} / ${num(a, 2)})`;
}

/* ---------- gradient ---------- */
export function gradientCss(g: Gradient, plain = false) {
  const stops = [...g.stops].sort((a, b) => a.at - b.at).map((s) => `${s.color} ${num(s.at, 1)}%`).join(", ");
  const space = plain || g.space === "srgb" ? "" : `in ${g.space}`;
  const head = g.kind === "linear" ? [`${num(g.angle, 1)}deg`, space] : g.kind === "conic" ? [g.angle ? `from ${num(g.angle, 1)}deg` : "", space] : ["circle", space];
  const h = head.filter(Boolean).join(" ");
  return `${g.kind}-gradient(${h ? `${h}, ` : ""}${stops})`;
}
const SIDES: Record<string, number> = { top: 0, "right top": 45, right: 90, "bottom right": 135, bottom: 180, "bottom left": 225, left: 270, "left top": 315 };
const turn = (s: string) => {
  const m = /(-?[\d.]+)(deg|turn|rad|grad)/.exec(s);
  return m ? +m[1] * { deg: 1, turn: 360, rad: 180 / Math.PI, grad: 0.9 }[m[2] as "deg"] : null;
};
export function parseGradient(css: string): Gradient | null {
  const m = /(linear|radial|conic)-gradient\(/i.exec(css);
  if (!m) return null;
  let depth = 1, end = m.index + m[0].length;
  const start = end;
  while (end < css.length && depth) { if (css[end] === "(") depth++; if (css[end] === ")") depth--; end++; }
  const parts = splitTop(css.slice(start, end - 1), ",");
  const kind = m[1].toLowerCase() as Gradient["kind"];
  const g: Gradient = { kind, angle: kind === "linear" ? 180 : 0, space: "srgb", stops: [] };
  if (parts[0] && !CSS.supports("color", splitTop(parts[0], " ")[0])) {
    const head = parts.shift()!;
    const side = /to\s+([a-z]+(?:\s+[a-z]+)?)/i.exec(head)?.[1].toLowerCase().replace(/\s+in$/, "").split(/\s+/).sort().join(" ");
    g.angle = turn(head) ?? (side != null && SIDES[side] != null ? SIDES[side] : g.angle);
    const sp = /\bin\s+(oklch|oklab)/i.exec(head)?.[1].toLowerCase();
    if (sp) g.space = sp as "oklch";
  }
  const raw: { color: string; at: number | null }[] = [];
  for (const p of parts) {
    const [color, ...pos] = splitTop(p, " ");
    if (!color || !CSS.supports("color", color)) continue;
    const at = pos.map((x) => (/%$/.test(x) ? parseFloat(x) : turn(x) != null ? (turn(x)! / 360) * 100 : null));
    raw.push({ color, at: at[0] ?? null });
    if (at[1] != null) raw.push({ color, at: at[1] });
  }
  if (raw.length < 2) return null;
  // Missing positions are spread evenly between their neighbours, like the browser does.
  raw[0].at ??= 0;
  raw[raw.length - 1].at ??= 100;
  for (let i = 1; i < raw.length; i++) {
    if (raw[i].at != null) continue;
    let j = i;
    while (raw[j].at == null) j++;
    const a = raw[i - 1].at!, b = raw[j].at!;
    for (let k = i; k < j; k++) raw[k].at = a + ((b - a) * (k - i + 1)) / (j - i + 1);
  }
  // A stop placed before its neighbour moves up to it, also like the browser does.
  for (let i = 1; i < raw.length; i++) raw[i].at = Math.max(raw[i].at!, raw[i - 1].at!);
  g.stops = raw.map((r) => ({ color: r.color, at: Math.max(0, Math.min(100, r.at!)) }));
  return g;
}

/* ---------- shadow ---------- */
export const shadowCss = (l: Layer[], sep = ", ") => (l.length ? l.map((s) => `${s.inset ? "inset " : ""}${[s.x, s.y, s.blur, s.spread].map((n) => (n ? `${num(n, 1)}px` : "0")).join(" ")} ${withAlpha(s.color, s.alpha)}`).join(sep) : "none");
export function parseShadow(css: string): Layer[] | null {
  const v = css.replace(/^[\s\S]*?box-shadow\s*:/i, "").replace(/[;}][\s\S]*$/, "").trim();
  const out: Layer[] = [];
  for (const part of splitTop(v, ",")) {
    const t = splitTop(part, " ");
    const n = t.filter((x) => /^-?[\d.]+(px|rem|em)?$/.test(x)).map((x) => parseFloat(x) * (/r?em$/.test(x) ? 16 : 1));
    const c = t.find((x) => !/^-?[\d.]+(px|rem|em)?$/.test(x) && x !== "inset");
    const color = c ? toHex(c) : { hex: "#000000", alpha: 1 };
    if (n.length < 2 || !color) return null;
    out.push({ x: n[0], y: n[1], blur: n[2] ?? 0, spread: n[3] ?? 0, color: color.hex, alpha: color.alpha, inset: t.includes("inset") });
  }
  return out.length ? out : null;
}
/** Soft shadow made of several layers, each larger and lighter than the one before. */
export function softShadow(height: number, strength: number, color: string, count = 5): Layer[] {
  return Array.from({ length: count }, (_, i) => {
    const t = ((i + 1) / count) ** 2;
    return { x: 0, y: Math.max(1, Math.round(height * t)), blur: Math.max(1, Math.round(height * t * 2)), spread: 0, color, alpha: +(strength / count / 100 * (1.4 - 0.8 * (i / count))).toFixed(3), inset: false };
  });
}

/* ---------- easing ---------- */
/** Damped spring from 0 to 1, sampled. bounce 0 … 0.9 */
export function spring(bounce: number, n = 40): number[] {
  const z = Math.max(0.1, 1 - bounce);
  // Long enough for the swing to fall below half a percent.
  const w = 1, end = z >= 1 ? 7.4 : 5.3 / z;
  return Array.from({ length: n + 1 }, (_, i) => {
    if (i === 0) return 0;
    if (i === n) return 1;
    const t = (i / n) * end;
    if (z >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
    const d = Math.sqrt(1 - z * z);
    return 1 - Math.exp(-z * t) * (Math.cos(d * t) + (z / d) * Math.sin(d * t));
  });
}
/** Drop samples that lie on a straight line anyway. */
export function springCss(bounce: number) {
  const pts = spring(bounce, 60).map((y, i) => [i / 60, y] as const);
  const keep = (a: number, b: number): number[] => {
    let far = -1, dist = 0.004;
    for (let i = a + 1; i < b; i++) {
      const y = pts[a][1] + ((pts[b][1] - pts[a][1]) * (pts[i][0] - pts[a][0])) / (pts[b][0] - pts[a][0]);
      if (Math.abs(y - pts[i][1]) > dist) { dist = Math.abs(y - pts[i][1]); far = i; }
    }
    return far < 0 ? [] : [...keep(a, far), far, ...keep(far, b)];
  };
  return `linear(${[0, ...keep(0, 60), 60].map((i) => (i === 0 ? "0" : i === 60 ? "1" : `${num(pts[i][1])} ${num(pts[i][0] * 100, 1)}%`)).join(", ")})`;
}
export const easeCss = (e: Ease) => (e.kind === "spring" ? springCss(e.bounce) : `cubic-bezier(${e.p.map((n) => num(n, 2)).join(", ")})`);
export const EASES: Record<string, Ease["p"]> = { linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], "ease-in": [0.42, 0, 1, 1], "ease-out": [0, 0, 0.58, 1], "ease-in-out": [0.42, 0, 0.58, 1] };
export function parseEase(css: string): Partial<Ease> | null {
  const m = /cubic-bezier\(([^)]+)\)/i.exec(css);
  const p = m ? m[1].split(",").map(Number) : (EASES[/\b(ease-in-out|ease-in|ease-out|ease|linear)\b(?!-)/.exec(css.replace(/linear-gradient/g, ""))?.[1] ?? ""] ?? null);
  if (!p || p.length !== 4 || p.some(Number.isNaN)) return null;
  const t = /(?:^|[\s:,])([\d.]+)(ms|s)\b/.exec(css);
  return { kind: "bezier", p: [Math.min(1, Math.max(0, p[0])), p[1], Math.min(1, Math.max(0, p[2])), p[3]], ...(t ? { ms: +t[1] * (t[2] === "s" ? 1000 : 1) } : {}) };
}

/* ---------- fluid type ---------- */
export type Step = { name: string; min: number; max: number; css: string; zoomRisk: boolean };
export function typeSteps(t: TypeScale): Step[] {
  const names = (i: number) => (i === 0 ? "base" : i > 0 ? (["lg", "xl"][i - 1] ?? `${i - 1}xl`) : (["sm", "xs"][-i - 1] ?? `${-i - 1}xs`));
  const out: Step[] = [];
  for (let i = t.up; i >= -t.down; i--) {
    const min = t.base[0] * t.ratio[0] ** i, max = t.base[1] * t.ratio[1] ** i;
    const u = (px: number) => (t.unit === "rem" ? `${num(px / 16, 4)}rem` : `${num(px, 2)}px`);
    const k = (max - min) / (t.vw[1] - t.vw[0]);
    const b = min - k * t.vw[0];
    const mid = Math.abs(b) < 1e-9 ? `${num(k * 100, 4)}vw` : `${u(b)} ${k < 0 ? "-" : "+"} ${num(Math.abs(k) * 100, 4)}vw`;
    const flat = Math.abs(max - min) < 0.005;
    // WCAG 1.4.4: text has to reach 200 % with browser zoom. Up to a factor of 2.5 that is safe.
    out.push({ name: names(i), min, max, css: flat ? u(min) : `clamp(${u(Math.min(min, max))}, ${mid}, ${u(Math.max(min, max))})`, zoomRisk: max / min > 2.5 });
  }
  return out;
}
export const sizeAt = (s: Step, t: TypeScale, vw: number) => s.min + (s.max - s.min) * Math.max(0, Math.min(1, (vw - t.vw[0]) / (t.vw[1] - t.vw[0])));

/* ---------- radius ---------- */
export function radiusCss(r: Radius) {
  const short = (v: number[]) => {
    const s = v.map((n) => (n ? `${num(n, 1)}${r.unit}` : "0"));
    if (s[1] === s[3]) { s.pop(); if (s[0] === s[2]) { s.pop(); if (s[0] === s[1]) s.pop(); } }
    return s.join(" ");
  };
  return r.split && r.h.some((x, i) => x !== r.v[i]) ? `${short(r.h)} / ${short(r.v)}` : short(r.h);
}
export function parseRadius(css: string): Radius | null {
  const v = css.replace(/^[\s\S]*?border-radius\s*:/i, "").replace(/[;}][\s\S]*$/, "").trim();
  const [a, b] = v.split("/");
  if (/%/.test(v) && /\d(px|r?em)/.test(v)) return null;
  const unit = /%/.test(v) ? "%" : "px";
  const read = (s: string) => {
    const n = s.trim().split(/\s+/).map((x) => (/^-?[\d.]+(px|%|rem|em)?$/.test(x) ? parseFloat(x) * (/em$/.test(x) ? 16 : 1) : NaN));
    if (!n.length || n.length > 4 || n.some(Number.isNaN)) return null;
    return [n[0], n[1] ?? n[0], n[2] ?? n[0], n[3] ?? n[1] ?? n[0]] as Radius["h"];
  };
  const h = read(a), w = b ? read(b) : h;
  return h && w ? { h, v: w, unit, split: !!b } : null;
}

/* ---------- which editor fits a pasted piece of CSS ---------- */
export type Found = { mode: "gradient"; value: Gradient } | { mode: "shadow"; value: Layer[] } | { mode: "motion"; value: Partial<Ease> } | { mode: "radius"; value: Radius } | { mode: "format" };
export function recognise(css: string): Found {
  const many = (css.match(/[\w-]+\s*:/g) ?? []).length > 2 && css.includes("{");
  if (!many) {
    const g = parseGradient(css);
    if (g) return { mode: "gradient", value: g };
    if (/box-shadow\s*:/i.test(css)) { const v = parseShadow(css); if (v) return { mode: "shadow", value: v }; }
    if (/border-radius\s*:/i.test(css)) { const v = parseRadius(css); if (v) return { mode: "radius", value: v }; }
    if (/cubic-bezier|transition|timing-function/i.test(css)) { const v = parseEase(css); if (v) return { mode: "motion", value: v }; }
  }
  return { mode: "format" };
}

/* ---------- format and minify ---------- */
type Tok = { t: "comment" | "string" | "punct" | "text"; v: string };
function* tokens(css: string): Generator<Tok> {
  // url(...) without quotes can hold semicolons (data: links), so it counts as one piece.
  const re = /\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"?|'(?:\\[\s\S]|[^'\\])*'?|url\(\s*[^"')\s][^)]*\)|[{};]|\s+|(?:(?!\/\*|url\()[^{};"'\s])+|[\s\S]/gi;
  for (const [v] of css.matchAll(re)) yield { t: v.startsWith("/*") ? "comment" : /^["']/.test(v) ? "string" : /^[{};]$/.test(v) ? "punct" : "text", v };
}
type Node = { kind: "comment"; v: string } | { kind: "decl"; v: string } | { kind: "block"; head: string; body: Node[] };
function parseCss(css: string): { nodes: Node[]; ok: boolean } {
  const root: Node[] = [];
  const stack: Node[][] = [root];
  let cur = "", ok = true;
  const flush = () => {
    const v = cur.replace(/\s+/g, " ").trim();
    if (v) stack.at(-1)!.push({ kind: "decl", v });
    cur = "";
  };
  const keep: string[] = [];
  let paren = 0;
  for (const k of tokens(css)) {
    if (k.t === "string") { cur += `\u0001${keep.push(k.v) - 1}\u0002`; continue; }
    if (k.t === "comment") { if (!cur.trim()) stack.at(-1)!.push({ kind: "comment", v: k.v }); continue; }
    if (k.t === "text") for (const c of k.v) paren += c === "(" ? 1 : c === ")" ? -1 : 0;
    if (k.t !== "punct" || (paren > 0 && k.v === ";")) { cur += k.v; continue; }
    paren = 0;
    if (k.v === ";") flush();
    else if (k.v === "{") {
      const b: Node = { kind: "block", head: cur.replace(/\s+/g, " ").trim(), body: [] };
      cur = "";
      stack.at(-1)!.push(b);
      stack.push(b.body);
    } else {
      flush();
      if (stack.length > 1) stack.pop();
      else ok = false;
    }
  }
  flush();
  const back = (s: string) => s.replace(/\u0001(\d+)\u0002/g, (_, i) => keep[+i]);
  const walk = (n: Node): Node => (n.kind === "block" ? { ...n, head: back(n.head), body: n.body.map(walk) } : { ...n, v: back(n.v) });
  return { nodes: root.map(walk), ok: ok && stack.length === 1 };
}
const outsideStrings = (s: string, f: (x: string) => string) => s.split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|url\([^)]*\))/g).map((x, i) => (i % 2 ? x : f(x))).join("");
/** "a:hover" inside nested rules is a selector, "color:red" a declaration: only declarations get a space. */
const decl = (v: string, tight: boolean) => {
  if (v.startsWith("@")) return v;
  const i = v.indexOf(":");
  if (i < 0) return v;
  const name = v.slice(0, i).trim(), val = v.slice(i + 1).trim();
  if (name.startsWith("--")) return `${name}:${tight ? "" : " "}${val}`;
  return `${name}:${tight ? "" : " "}${outsideStrings(val, (x) => (tight ? x.replace(/\s*,\s*/g, ",").replace(/\s*!important/g, "!important") : x.replace(/\s*,\s*/g, ", ").replace(/\s*!\s*important/g, " !important")))}`;
};
const head = (h: string, tight: boolean) =>
  outsideStrings(h, (x) => (h.startsWith("@") ? x.replace(/\s*,\s*/g, tight ? "," : ", ").replace(/(?<!selector)\(\s*([\w-]+)\s*:\s*/gi, (m, name) => (/^@scope/i.test(h) ? m : `(${name}:${tight ? "" : " "}`)) : x.replace(/\s*>\s*/g, tight ? ">" : " > ").replace(/\s*,\s*/g, tight ? "," : ",\n")));

export function formatCss(css: string, minify: boolean, indent = 2): { css: string; ok: boolean } {
  const { nodes, ok } = parseCss(css);
  if (minify) {
    const w = (ns: Node[]): string => {
      const parts = ns.filter((n) => n.kind !== "comment" || n.v.startsWith("/*!"));
      return parts.map((n, i) => (n.kind === "block" ? (n.head.startsWith("@") || n.body.some((b) => b.kind !== "comment") ? `${head(n.head, true)}{${w(n.body)}}` : "") : n.kind === "comment" ? n.v : decl(n.v, true) + (i < parts.length - 1 || n.v.startsWith("@") ? ";" : ""))).join("");
    };
    return { css: w(nodes), ok };
  }
  const w = (ns: Node[], d: number): string => {
    const pad = " ".repeat(indent * d);
    return ns
      .map((n, i) => {
        const gap = i > 0 && (n.kind === "block" || (ns[i - 1].kind === "block")) && !(ns[i - 1].kind === "comment") ? "\n" : "";
        if (n.kind === "comment") return `${gap}${pad}${n.v}`;
        if (n.kind === "decl") return `${gap}${pad}${decl(n.v, false)};`;
        return `${gap}${pad}${head(n.head, false).replace(/\n/g, `\n${pad}`)} {${n.body.length ? `\n${w(n.body, d + 1)}\n${pad}` : ""}}`;
      })
      .join("\n");
  };
  return { css: w(nodes, 0), ok };
}

/** Tailwind class with an arbitrary value: spaces become underscores. */
export const tw = (prefix: string, v: string) => `${prefix}-[${v.replace(/_/g, "\\_").replace(/,\s+/g, ",").replace(/\s+/g, "_")}]`;
