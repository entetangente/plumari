import { parseNum } from "@/lib/number";
import { dimText, flat, isNone, NONE, parseUnit, power, same, symbol, times, toSI, type Dim, type Unit } from "./units";

/** Formulas as small trees: read, work out, solve for a letter, find the unit. Pure functions, no DOM. */
export type Fn = "sin" | "cos" | "tan" | "asin" | "acos" | "atan" | "ln" | "log" | "exp" | "sqrt" | "abs";
export type Node =
  | { k: "num"; v: number }
  | { k: "var"; n: string }
  | { k: "qty"; v: number; u: Unit }
  | { k: "neg"; a: Node }
  | { k: "fact"; a: Node }
  | { k: "fn"; f: Fn; a: Node }
  | { k: "+" | "-" | "*" | "/" | "^"; a: Node; b: Node };

export type Trouble = "syntax" | "number" | "bracket" | "name";
export class ReadError extends Error {
  constructor(readonly why: Trouble, readonly what = "") { super(why); }
}

const FNS: Record<string, Fn> = { sin: "sin", cos: "cos", tan: "tan", asin: "asin", acos: "acos", atan: "atan", arcsin: "asin", arccos: "acos", arctan: "atan", ln: "ln", log: "log", lg: "log", exp: "exp", sqrt: "sqrt", wurzel: "sqrt", abs: "abs" };
const GREEK: Record<string, string> = { alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", eta: "η", theta: "θ", lambda: "λ", mu: "μ", nu: "ν", rho: "ρ", sigma: "σ", tau: "τ", phi: "φ", omega: "ω", pi: "π" };
const WORDS = ["Ekin", "Epot", "Eges", "Epot", "Eel"];
const FRAC: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };

type Tok = { t: "num"; v: number } | { t: "var"; n: string } | { t: "qty"; v: number; u: Unit } | { t: "fn"; f: Fn } | { t: "op"; o: string };
export type How = {
  lang?: string;
  /** whole words are one name (our own formulas), or letters stand next to each other as in a notebook */
  words?: boolean;
  /** letters after a number: units, letters of the formula, or whatever is more likely */
  letters?: "auto" | "units" | "symbols";
  /** every letter is a unit, as in "N = kg·m/s²" */
  allUnits?: boolean;
};
export type Read = { node: Node; /** a number was followed by letters that could be a unit */ unsure: boolean };

const LETTER = /^[\p{L}Ω∆]/u;
/** One letter of a formula with what hangs below it: v0, E_kin, ΔT. */
const NAME = /^(?:[Δ∆][\p{L}](?!\p{Ll}{2})|[\p{L}∆Δ])(?:_\{([^}]*)\}|_([\p{L}\d]+)|(\d+)|([₀-₉]+))?/u;
const sub = (s: string) => s.replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080));

function tokens(src: string, how: How): { toks: Tok[]; unsure: boolean } {
  const s = flat(src).replace(/\*\*/g, "^").replace(/[−–]/g, "-").replace(/∆/g, "Δ").replace(/\u2126/g, "Ω");
  const toks: Tok[] = [];
  let unsure = false, i = 0;
  while (i < s.length) {
    const rest = s.slice(i);
    if (/^\s/.test(rest)) { i++; continue; }
    if (Object.hasOwn(FRAC, rest[0])) { toks.push({ t: "num", v: FRAC[rest[0]] }); i++; continue; }
    let m = /^(?:\d[\d.,]*|[.,]\d+)(?:[eE][+-]?\d+)?/.exec(rest);
    if (m) {
      const raw = m[0].replace(/[.,]$/, "");
      const v = parseNum(raw, how.lang ?? "en");
      if (!Number.isFinite(v)) throw new ReadError("number", raw);
      i += raw.length;
      const before = toks.at(-1);
      const power = before?.t === "op" && before.o === "^";
      const u = how.words || power ? null : unitAfter(s.slice(i));
      if (u) {
        // "½ m v²" and "2 m" are where letters and units look alike.
        const factor = (before?.t === "op" && before.o === "/") || (Number.isInteger(v) && v >= 1 && v <= 4);
        const clear = u.clear || !factor;
        unsure = true;
        if (how.letters === "units" || how.allUnits || (how.letters !== "symbols" && clear)) {
          toks.push({ t: "qty", v, u: u.unit });
          i += u.length;
          continue;
        }
      }
      toks.push({ t: "num", v });
      continue;
    }
    if (rest[0] === "√") { toks.push({ t: "fn", f: "sqrt" }); i++; continue; }
    if (rest[0] === "°" || (how.allUnits && LETTER.test(rest))) {
      m = /^(?:°[CF]?|[\p{L}Ω]+)/u.exec(rest)!;
      const u = parseUnit(m[0]);
      if (!u) throw new ReadError("name", m[0]);
      toks.push({ t: "qty", v: 1, u: { ...u, off: undefined } });
      i += m[0].length;
      continue;
    }
    if (LETTER.test(rest)) {
      const run = /^\p{L}+/u.exec(rest)![0];
      const f = Object.keys(FNS).filter((k) => run.toLowerCase().startsWith(k)).sort((a, b) => b.length - a.length)[0];
      // "sin α" and "sin(…)", but not the first letters of a longer word.
      if (f && (run.length === f.length || !how.words)) { toks.push({ t: "fn", f: FNS[f] }); i += f.length; continue; }
      if (how.words) {
        m = /^[\p{L}][\p{L}\d_°]*/u.exec(rest)!;
        toks.push({ t: "var", n: GREEK[m[0]] ?? m[0] });
        i += m[0].length;
        continue;
      }
      const word = WORDS.find((w) => rest.startsWith(w)) ;
      if (word) { toks.push({ t: "var", n: `${word[0]}_${word.slice(1)}` }); i += word.length; continue; }
      const greek = Object.keys(GREEK).filter((g) => run === g || (run.startsWith(g) && g.length > 3)).sort((a, b) => b.length - a.length)[0];
      if (greek) {
        const low = /^(?:_\{?([\p{L}\d]+)\}?|(\d+))/u.exec(rest.slice(greek.length));
        toks.push({ t: "var", n: GREEK[greek] + (low ? (low[1] ? `_${low[1]}` : low[2]) : "") });
        i += greek.length + (low?.[0].length ?? 0);
        continue;
      }
      m = NAME.exec(rest)!;
      const low = m[1] ?? m[2];
      const head = /^(?:Δ\p{L}|\p{L})/u.exec(m[0])![0];
      toks.push({ t: "var", n: head + (low ? (/^\d+$/.test(low) ? low : `_${low}`) : sub(m[3] ?? m[4] ?? "")) });
      i += m[0].length;
      continue;
    }
    const c = "·×⋅".includes(rest[0]) ? "*" : rest[0] === ":" || rest[0] === "÷" ? "/" : rest[0] === "[" || rest[0] === "{" ? "(" : rest[0] === "]" || rest[0] === "}" ? ")" : rest[0];
    if (!"+-*/^()!%".includes(c)) throw new ReadError("syntax", rest[0]);
    toks.push({ t: "op", o: c });
    i++;
  }
  return { toks, unsure };
}

/** The unit that starts here. Products and fractions only without spaces: "5 kg · a" is a mass times an acceleration. */
function unitAfter(s: string): { unit: Unit; length: number; clear: boolean } | null {
  const lead = /^\s*/.exec(s)![0].length;
  const EXP = String.raw`(?:\^\(?-?\d+\)?)?`;
  const one = String.raw`(?:°[CF]?|[\p{L}Ω]+)${EXP}`;
  const m = new RegExp(String.raw`^${one}(?:[·*⋅/](?:\(${one}(?:[·*⋅ ]${one})*\)|${one}))*`, "u").exec(s.slice(lead));
  if (!m) return null;
  // The longest part that is a unit.
  for (let end = m[0].length; end > 0; ) {
    const t = m[0].slice(0, end);
    const unit = parseUnit(t);
    const next = s.slice(lead + end);
    if (unit && !/^[\p{L}\d_₀-₉]/u.test(next)) return { unit, length: lead + end, clear: t.replace(/\^.*/, "").length > 1 && !(t.length === 2 && /^m[gA-Z]$/.test(t)) };
    end = Math.max(t.lastIndexOf("/"), t.lastIndexOf("*"), t.lastIndexOf("·"), t.lastIndexOf("⋅"));
  }
  return null;
}

export function read(src: string, how: How = {}): Read {
  const { toks, unsure } = tokens(src, how);
  let i = 0;
  const op = (o: string) => { const t = toks[i]; return t?.t === "op" && t.o === o; };
  const starts = () => { const t = toks[i]; return !!t && (t.t !== "op" || t.o === "("); };
  const sum = (): Node => {
    let a = prod();
    while (op("+") || op("-")) {
      const k = (toks[i++] as { o: "+" | "-" }).o;
      a = { k, a, b: prod() };
    }
    return a;
  };
  const prod = (): Node => {
    let a = unary();
    for (;;) {
      if (op("*") || op("/")) {
        const k = (toks[i++] as { o: "*" | "/" }).o;
        a = { k, a, b: unary() };
      } else if (starts()) a = { k: "*", a, b: unary() };
      else return a;
    }
  };
  const unary = (): Node => {
    if (op("-")) { i++; return { k: "neg", a: unary() }; }
    if (op("+")) { i++; return unary(); }
    return pow();
  };
  const pow = (): Node => {
    let a = atom();
    for (;;) {
      if (op("!")) { i++; a = { k: "fact", a }; }
      else if (op("%")) { i++; a = { k: "/", a, b: { k: "num", v: 100 } }; }
      else break;
    }
    if (op("^")) { i++; return { k: "^", a, b: unary() }; }
    return a;
  };
  const atom = (): Node => {
    const t = toks[i++];
    if (!t) throw new ReadError("syntax");
    if (t.t === "num") return { k: "num", v: t.v };
    if (t.t === "qty") return { k: "qty", v: t.v, u: t.u };
    if (t.t === "var") return { k: "var", n: t.n };
    if (t.t === "fn") {
      // sin²(x) is written that way in every book.
      if (op("^")) {
        i++;
        const p = atom();
        return { k: "^", a: { k: "fn", f: t.f, a: op("(") ? atom() : pow() }, b: p };
      }
      return { k: "fn", f: t.f, a: op("(") ? atom() : op("-") ? unary() : pow() };
    }
    if (t.o === "(") {
      const a = sum();
      if (!op(")")) throw new ReadError("bracket");
      i++;
      return a;
    }
    throw new ReadError(t.o === ")" ? "bracket" : "syntax", t.o);
  };
  if (!toks.length) throw new ReadError("syntax");
  const node = sum();
  if (i < toks.length) throw new ReadError(op(")") ? "bracket" : "syntax");
  return { node, unsure };
}

/* Working out ---------------------------------------------------------------- */
const D2R = Math.PI / 180;
function trig(f: "sin" | "cos" | "tan", x: number, deg: boolean): number {
  if (deg) {
    // The well-known places exactly: sin 180° is 0, tan 90° does not exist.
    const r = ((x % 360) + 360) % 360;
    if (r % 90 === 0) {
      const s = [0, 1, 0, -1][r / 90], c = [1, 0, -1, 0][r / 90];
      return f === "sin" ? s : f === "cos" ? c : c === 0 ? NaN : s / c;
    }
    x = r * D2R;
  }
  const v = Math[f](x);
  if (f === "tan" && Math.abs(v) > 1e15) return NaN;
  return Math.abs(v) < 1e-15 && Math.abs(x) > 1e-9 ? 0 : v;
}
export function work(n: Node, env: Record<string, number> = {}, deg = false): number {
  switch (n.k) {
    case "num": return n.v;
    case "qty": return toSI(n.v, n.u);
    case "var": if (n.n === "π") return Math.PI; if (!Object.hasOwn(env, n.n)) throw new ReadError("name", n.n); return env[n.n];
    case "neg": return -work(n.a, env, deg);
    case "fact": {
      const v = work(n.a, env, deg);
      if (!Number.isInteger(v) || v < 0) return NaN;
      if (v > 170) return Infinity;
      let r = 1;
      for (let i = 2; i <= v; i++) r *= i;
      return r;
    }
    case "fn": {
      const x = work(n.a, env, deg);
      switch (n.f) {
        case "sin": case "cos": case "tan": return trig(n.f, x, deg);
        case "asin": case "acos": case "atan": return Math[n.f](x) / (deg ? D2R : 1);
        case "ln": return Math.log(x);
        case "log": return Math.log10(x);
        default: return Math[n.f](x);
      }
    }
    default: {
      const a = work(n.a, env, deg), b = work(n.b, env, deg);
      return n.k === "+" ? a + b : n.k === "-" ? a - b : n.k === "*" ? a * b : n.k === "/" ? (b === 0 ? NaN : a / b) : a ** b;
    }
  }
}

export function names(n: Node, out: string[] = []): string[] {
  if (n.k === "var") { if (n.n !== "π" && !out.includes(n.n)) out.push(n.n); }
  else if ("a" in n) { names(n.a, out); if ("b" in n) names(n.b, out); }
  return out;
}
const count = (n: Node, x: string): number => (n.k === "var" ? +(n.n === x) : "a" in n ? count(n.a, x) + ("b" in n ? count(n.b, x) : 0) : 0);

/* Units ---------------------------------------------------------------------- */
export type UnitTrouble = { why: "sum"; a: Node; b: Node; da: Dim; db: Dim } | { why: "fn"; f: Fn; d: Dim } | { why: "exponent"; d: Dim };
export class UnitError extends Error {
  constructor(readonly at: UnitTrouble) { super(at.why); }
}
export function dimOf(n: Node, env: Record<string, Dim>): Dim {
  switch (n.k) {
    case "num": return NONE;
    case "qty": return n.u.d;
    case "var": return n.n === "π" ? NONE : (env[n.n] ?? NONE);
    case "neg": return dimOf(n.a, env);
    case "fact": case "fn": {
      const d = dimOf(n.a, env);
      if (n.k === "fn" && n.f === "sqrt") return power(d, 0.5);
      if (n.k === "fn" && n.f === "abs") return d;
      if (!isNone(d)) throw new UnitError({ why: "fn", f: n.k === "fn" ? n.f : "abs", d });
      return NONE;
    }
    case "+": case "-": {
      const da = dimOf(n.a, env), db = dimOf(n.b, env);
      if (!same(da, db)) throw new UnitError({ why: "sum", a: n.a, b: n.b, da, db });
      return da;
    }
    case "*": return times(dimOf(n.a, env), dimOf(n.b, env));
    case "/": return times(dimOf(n.a, env), dimOf(n.b, env), -1);
    default: {
      const da = dimOf(n.a, env), db = dimOf(n.b, env);
      if (!isNone(db)) throw new UnitError({ why: "exponent", d: db });
      if (isNone(da)) return NONE;
      // With a letter up there the unit would depend on its value.
      if (names(n.b).length) throw new UnitError({ why: "exponent", d: db });
      return power(da, work(n.b));
    }
  }
}

/* Solving for one letter ------------------------------------------------------ */
const num = (v: number): Node => ({ k: "num", v });
const bin = (k: "+" | "-" | "*" | "/" | "^", a: Node, b: Node): Node => ({ k, a, b });
const fn = (f: Fn, a: Node): Node => ({ k: "fn", f, a });

/** left = right, solved for x. Null when x stands there more than once or in a place without a way back. */
export function solve(left: Node, right: Node, x: string): Node | null {
  if (count(left, x) + count(right, x) !== 1) return null;
  let [a, r] = count(left, x) ? [left, right] : [right, left];
  while (a.k !== "var") {
    if (a.k === "num" || a.k === "qty" || a.k === "fact") return null;
    if (a.k === "neg") { r = { k: "neg", a: r }; a = a.a; continue; }
    if (a.k === "fn") {
      const back: Partial<Record<Fn, (n: Node) => Node>> = { sin: (n) => fn("asin", n), cos: (n) => fn("acos", n), tan: (n) => fn("atan", n), asin: (n) => fn("sin", n), acos: (n) => fn("cos", n), atan: (n) => fn("tan", n), ln: (n) => fn("exp", n), log: (n) => bin("^", num(10), n), exp: (n) => fn("ln", n), sqrt: (n) => bin("^", n, num(2)) };
      const b = back[a.f];
      if (!b) return null;
      r = b(r);
      a = a.a;
      continue;
    }
    const inA = count(a.a, x) > 0;
    const o: Node = inA ? a.b : a.a;
    switch (a.k) {
      case "+": r = bin("-", r, o); break;
      case "-": r = inA ? bin("+", r, o) : bin("-", o, r); break;
      case "*": r = bin("/", r, o); break;
      case "/": r = inA ? bin("*", r, o) : bin("/", o, r); break;
      case "^":
        if (inA) r = o.k === "num" && o.v === 2 ? fn("sqrt", r) : bin("^", r, bin("/", num(1), o));
        else r = bin("/", fn("ln", r), fn("ln", o));
    }
    a = inA ? a.a : a.b;
  }
  return tidy(r);
}

/** Fractions within fractions and stray numbers put in order, so that the result looks as in a book. */
export function tidy(n: Node): Node {
  if (n.k === "*" || n.k === "/") {
    const up: Node[] = [], down: Node[] = [];
    let p = 1, q = 1;
    const walk = (m: Node, high: boolean) => {
      if (m.k === "*") { walk(m.a, high); walk(m.b, high); }
      else if (m.k === "/") { walk(m.a, high); walk(m.b, !high); }
      else if (m.k === "neg") { p = -p; walk(m.a, high); }
      else {
        const t = tidy(m);
        if (t.k === "*" || t.k === "/" || t.k === "neg") walk(t, high);
        else if (t.k === "num") { if (high) p *= t.v; else q *= t.v; }
        else (high ? up : down).push(t);
      }
    };
    walk(n, true);
    if (Number.isInteger(p) && Number.isInteger(q) && q) {
      let [a, b] = [Math.abs(p), Math.abs(q)];
      while (b) [a, b] = [b, a % b];
      p /= a || 1;
      q /= a || 1;
      if (q < 0) { p = -p; q = -q; }
    }
    const chain = (c: number, list: Node[]): Node => {
      const all = c === 1 && list.length ? list : [num(c), ...list];
      return all.reduce((a, b) => bin("*", a, b));
    };
    const a = chain(Math.abs(p), up);
    const out = q === 1 && !down.length ? a : bin("/", a, chain(q, down));
    return p < 0 ? { k: "neg", a: out } : out;
  }
  if (n.k === "neg") {
    const a = tidy(n.a);
    return a.k === "neg" ? a.a : a.k === "num" ? num(-a.v) : a.k === "-" ? bin("-", a.b, a.a) : { k: "neg", a };
  }
  if (n.k === "fn") {
    const a = tidy(n.a);
    return fn(n.f, a);
  }
  if (n.k === "+" || n.k === "-" || n.k === "^") {
    const a = tidy(n.a), b = tidy(n.b);
    if (n.k === "+" && b.k === "neg") return bin("-", a, b.a);
    if (n.k === "-" && b.k === "neg") return bin("+", a, b.a);
    return bin(n.k, a, b);
  }
  return n;
}

/** The unit of a side in words for people: "m/s²", with its own name when it has one. */
export { dimText, symbol };
