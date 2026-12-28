import { MASS } from "./elements";
import { flat } from "./units";

/** Reaction equations: read as people type them, count the atoms, find the numbers that balance them. No DOM. */
export type Species = { coef: Frac; given: boolean; atoms: Record<string, number>; charge: number; /** formula in pieces for display */ parts: Part[]; state: string; key: string };
export type Part = { t: string; at?: "sub" | "sup" };
export type Problem = { why: "empty" | "arrow" | "side" | "element" | "bracket" | "syntax"; what?: string };
export class ReactionError extends Error {
  constructor(readonly p: Problem) { super(p.why); }
}

/* Fractions, exact ------------------------------------------------------------ */
export type Frac = { n: bigint; d: bigint };
const gcd = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
const F = (n: bigint, d = 1n): Frac => { if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return { n: n / g, d: d / g }; };
const add = (a: Frac, b: Frac) => F(a.n * b.d + b.n * a.d, a.d * b.d);
const mul = (a: Frac, b: Frac) => F(a.n * b.n, a.d * b.d);
const div = (a: Frac, b: Frac) => F(a.n * b.d, a.d * b.n);
export const value = (f: Frac) => Number(f.n) / Number(f.d);
export const fracText = (f: Frac) => (f.d === 1n ? String(f.n) : `${f.n}/${f.d}`);

/* Reading --------------------------------------------------------------------- */
const HALF: Record<string, string> = { "½": "1/2", "¼": "1/4", "¾": "3/4", "⅓": "1/3", "⅔": "2/3" };
const ARROW = /<=+>|<-+>|[-–—]+>|=+>|⟶|→|⇌|⇄|⇆|↔|⟷|=/;
const STATE = /^\((aq|s|l|g|f|fl|solv)\)/i;

const clean = (s: string) => flat(s.replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080)).replace(/₊/g, "+").replace(/[½¼¾⅓⅔]/g, (c) => HALF[c])).replace(/[−–](?!>)/g, "-").replace(/[{}]/g, "").replace(/[·•*⋅∙]/g, "·");

function coefficient(s: string): { coef: Frac; given: boolean; rest: string } {
  const m = /^(?:\((\d+)\/(\d+)\)|(\d+)\s*\/\s*(\d+)|(\d+)[.,](\d+)|(\d+))\s*/.exec(s);
  if (!m) return { coef: F(1n), given: false, rest: s };
  const [a, b] = m[1] ? [m[1], m[2]] : [m[3], m[4]];
  const coef = a ? (BigInt(b) ? F(BigInt(a), BigInt(b)) : F(0n)) : m[5] ? F(BigInt(m[5] + m[6]), 10n ** BigInt(m[6].length)) : F(BigInt(m[7]));
  return { coef, given: true, rest: s.slice(m[0].length) };
}

/** "Fe2(SO4)3", "CuSO4·5H2O", "SO4^2-", "NH4+", "Fe3+", "e-". */
export function species(raw: string): Species {
  const { coef, given, rest } = coefficient(clean(raw).trim());
  let s = rest.trim(), state = "", charge = 0;
  const st = /\((aq|s|l|g|f|fl|solv)\)$/i.exec(s);
  if (st) { state = st[1].toLowerCase(); s = s.slice(0, st.index).trim(); }
  if (!s) throw new ReactionError({ why: "syntax", what: raw.trim() });

  // The charge at the end. "Fe3+" is a threefold ion, "NH4+" a single one, "SO42-" ends in 2-.
  let c = /\s*\^\(?(\d*)\s*([+-])\)?$/.exec(s) ?? /\s*\^\(?([+-])(\d*)\)?$/.exec(s) ?? /\s+(\d*)([+-])$/.exec(s);
  if (c) {
    const [n, sign] = /[+-]/.test(c[1]) ? [c[2], c[1]] : [c[1], c[2]];
    charge = (n ? +n : 1) * (sign === "+" ? 1 : -1);
    s = s.slice(0, c.index);
  } else if ((c = /(\d*)([+-]+)$/.exec(s))) {
    const digits = c[1], body = s.slice(0, c.index);
    const n = c[2].length > 1 ? c[2].length : digits && (/^[A-Z][a-z]?$/.test(body) || digits.length > 1 || body.endsWith("]")) ? +digits.at(-1)! : 1;
    const used = c[2].length === 1 && digits && n === +digits.at(-1)! && (/^[A-Z][a-z]?$/.test(body) || digits.length > 1 || body.endsWith("]")) ? 1 : 0;
    charge = n * (c[2][0] === "+" ? 1 : -1);
    s = body + digits.slice(0, digits.length - used);
  }
  s = s.trim();
  const parts: Part[] = [];
  const atoms: Record<string, number> = {};
  const sup = () => { if (charge) parts.push({ t: `${Math.abs(charge) > 1 ? Math.abs(charge) : ""}${charge > 0 ? "+" : "−"}`, at: "sup" }); };
  if (s === "e") {
    if (!charge) charge = -1;
    parts.push({ t: "e" });
    sup();
    return { coef, given, atoms, charge, parts, state, key: `e${charge}` };
  }
  for (const [k, piece] of s.split("·").entries()) {
    let mult = 1, t = piece.trim();
    if (k) {
      parts.push({ t: " · " });
      const m = /^(\d+)\s*/.exec(t);
      if (m) { mult = +m[1]; t = t.slice(m[0].length); parts.push({ t: m[1] }); }
    }
    if (!t) throw new ReactionError({ why: "syntax", what: raw.trim() });
    count(t, mult, atoms, parts, raw.trim());
  }
  sup();
  return { coef, given, atoms, charge, parts, state, key: parts.map((p) => (p.at === "sup" ? `^${p.t}` : p.t)).join("") };
}
function count(s: string, mult: number, atoms: Record<string, number>, parts: Part[], raw: string) {
  const stack: Record<string, number>[] = [{}];
  const open: string[] = [];
  let i = 0;
  const number = () => {
    const m = /^\d+/.exec(s.slice(i));
    if (!m) return 1;
    i += m[0].length;
    parts.push({ t: m[0], at: "sub" });
    return +m[0];
  };
  while (i < s.length) {
    const ch = s[i];
    if (ch === "(" || ch === "[") { open.push(ch); stack.push({}); parts.push({ t: ch }); i++; continue; }
    if (ch === ")" || ch === "]") {
      if (open.pop() !== (ch === ")" ? "(" : "[")) throw new ReactionError({ why: "bracket", what: raw });
      parts.push({ t: ch });
      i++;
      const n = number();
      const inner = stack.pop()!, outer = stack.at(-1)!;
      for (const e in inner) outer[e] = (outer[e] ?? 0) + inner[e] * n;
      continue;
    }
    const m = /^(?:[A-Z][a-z]?|\p{L}+)/u.exec(s.slice(i));
    if (!m) throw new ReactionError({ why: "syntax", what: raw });
    const e = m[0];
    if (!Object.hasOwn(MASS, e)) throw new ReactionError({ why: "element", what: e });
    i += e.length;
    parts.push({ t: e });
    stack.at(-1)![e] = (stack.at(-1)![e] ?? 0) + number();
  }
  if (open.length) throw new ReactionError({ why: "bracket", what: raw });
  for (const e in stack[0]) atoms[e] = (atoms[e] ?? 0) + stack[0][e] * mult;
}

/** Splits at the plus signs that join substances and leaves those that are a charge. */
function split(side: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (let i = 0; i < side.length; i++) {
    if (side[i] !== "+") continue;
    const after = side.slice(i + 1).trimStart(), spaced = /\s/.test(side[i - 1] ?? "") && /\s/.test(side[i + 1] ?? "");
    const isCharge = !spaced && side.slice(from, i).trim() !== "" && (!after || /^[+)}\]]/.test(after) || STATE.test(after));
    if (isCharge) continue;
    out.push(side.slice(from, i));
    from = i + 1;
  }
  out.push(side.slice(from));
  return out;
}

export type Equation = { left: Species[]; right: Species[]; both: boolean };
export function parseReaction(text: string): Equation {
  const t = text.replace(/\s+/g, " ").trim();
  if (!t) throw new ReactionError({ why: "empty" });
  const m = ARROW.exec(t);
  if (!m) throw new ReactionError({ why: "arrow" });
  const sides = [t.slice(0, m.index), t.slice(m.index + m[0].length)];
  if (ARROW.test(sides[1])) throw new ReactionError({ why: "arrow" });
  if (sides.some((x) => !x.trim())) throw new ReactionError({ why: "side" });
  const [left, right] = sides.map((x) => split(clean(x)).map(species));
  return { left, right, both: /[⇌⇄⇆↔⟷]|<[=-]+>/.test(m[0]) };
}

/* Balance --------------------------------------------------------------------- */
export type Row = { what: string; left: Frac; right: Frac };
export type Balance = {
  rows: Row[];
  ok: boolean;
  /** balanced, but every number could be divided by this */
  common: bigint;
  /** smallest whole numbers, left side first */
  best: bigint[] | null;
  why?: { kind: "missing"; elements: string[] } | { kind: "none" } | { kind: "many" } | { kind: "side"; at: number[] };
};
export function balance(eq: Equation): Balance {
  const all = [...eq.left, ...eq.right], n = all.length, k = eq.left.length;
  const elements = [...new Set(all.flatMap((s) => Object.keys(s.atoms)))];
  const charged = all.some((s) => s.charge);
  const amount = (s: Species, what: string) => BigInt(what === "" ? s.charge : (s.atoms[what] ?? 0));
  const whats = charged ? [...elements, ""] : elements;
  const total = (list: Species[], w: string) => list.reduce((a, s) => add(a, mul(s.coef, F(amount(s, w)))), F(0n));
  const rows = whats.map((what) => ({ what, left: total(eq.left, what), right: total(eq.right, what) }));
  const positive = all.every((s) => s.coef.n > 0n);
  const ok = positive && rows.every((r) => r.left.n === r.right.n && r.left.d === r.right.d);
  const whole = all.every((s) => s.coef.d === 1n);
  const common = whole ? all.reduce((g, s) => gcd(g, s.coef.n), 0n) : 1n;

  // Row reduction with exact fractions; what is left free spans the solutions.
  const m = whats.map((w) => all.map((s, i) => F(amount(s, w) * (i < k ? 1n : -1n))));
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < n && r < m.length; c++) {
    const p = m.findIndex((row, i) => i >= r && row[c].n !== 0n);
    if (p < 0) continue;
    [m[r], m[p]] = [m[p], m[r]];
    const head = m[r][c];
    m[r] = m[r].map((x) => div(x, head));
    for (let i = 0; i < m.length; i++) if (i !== r && m[i][c].n !== 0n) { const f = m[i][c]; m[i] = m[i].map((x, j) => add(x, mul(F(-f.n, f.d), m[r][j]))); }
    pivots.push(c);
    r++;
  }
  const free = [...Array(n).keys()].filter((c) => !pivots.includes(c));
  const base = { rows, ok, common: common || 1n };
  const missing = elements.filter((e) => !eq.left.some((s) => s.atoms[e]) || !eq.right.some((s) => s.atoms[e]));
  if (missing.length) return { ...base, best: null, why: { kind: "missing", elements: missing } };
  if (!free.length) return { ...base, best: null, why: { kind: "none" } };
  if (free.length > 1) return { ...base, best: null, why: { kind: "many" } };
  const x = Array.from({ length: n }, () => F(0n));
  x[free[0]] = F(1n);
  pivots.forEach((c, i) => { x[c] = F(-m[i][free[0]].n, m[i][free[0]].d); });
  const lcm = x.reduce((l, f) => (l / gcd(l, f.d)) * f.d, 1n);
  let ints = x.map((f) => (f.n * lcm) / f.d);
  const g = ints.reduce((a, b) => gcd(a, b), 0n) || 1n;
  const minus = ints.filter((v) => v < 0n).length > ints.filter((v) => v > 0n).length;
  ints = ints.map((v) => (minus ? -v : v) / g);
  const wrong = ints.flatMap((v, i) => (v <= 0n ? [i] : []));
  if (wrong.length) return { ...base, best: null, why: { kind: "side", at: wrong } };
  return { ...base, best: ints };
}

export const molarMass = (s: Species) => Object.entries(s.atoms).reduce((m, [e, n]) => m + MASS[e] * n, 0);

const plainPart = (p: Part) => (p.at === "sup" ? `^${p.t.replace("−", "-")}` : p.t);
/** As one types it, with the given numbers in front. */
export function writeReaction(eq: Equation, coefs: bigint[]): string {
  const one = (s: Species, c: bigint) => `${c === 1n ? "" : `${c} `}${s.parts.map(plainPart).join("")}${s.state ? `(${s.state})` : ""}`;
  const k = eq.left.length;
  return `${eq.left.map((s, i) => one(s, coefs[i])).join(" + ")} ${eq.both ? "⇌" : "→"} ${eq.right.map((s, i) => one(s, coefs[k + i])).join(" + ")}`;
}
