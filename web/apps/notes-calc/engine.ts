import { DAY, HM, KWH, MONTH, WEEK, YEAR, findUnit, type Dims, type Unit } from "./units";

/**
 * Note calculator engine: turns free text into one result per line. Words it does not know are
 * labels and are skipped, so "Miete 1.240 € + 19 %" works as written. Pure functions, no DOM.
 */
export type NumFmt = "de" | "en";
type Term = { u: Unit; p: number };
export type Num = { t: "num"; v: number; units: Term[]; pct?: boolean };
export type DateVal = { t: "date"; day: number };
export type Value = Num | DateVal;
export type Problem = "operator" | "units" | "rate" | "syntax" | "zero";
export type Line = {
  kind: "empty" | "heading" | "note" | "value" | "problem";
  value?: Value;
  problem?: Problem;
  /** the two units that do not fit together */
  detail?: string;
  /** name this line defines ("Miete: …" or "satz = …") */
  name?: string;
  definition?: boolean;
  /** built from other lines, so it does not count towards the total again */
  derived?: boolean;
  tokens: Span[];
};
/** For highlighting: which part of the line plays which role. */
export type Span = { from: number; to: number; role: "num" | "unit" | "op" | "var" | "fn" | "name" };
export type Sheet = { lines: Line[]; totals: Num[]; vars: { name: string; value: Value }[] };

class Fail extends Error {
  constructor(
    readonly problem: Problem,
    readonly detail?: string,
  ) {
    super(problem);
  }
}

/* ---------- quantities ---------- */
const num = (v: number, units: Term[] = [], pct = false): Num => ({ t: "num", v, units, ...(pct ? { pct } : {}) });

function dimsOf(units: Term[]): Dims {
  const d: Dims = {};
  for (const { u, p } of units) for (const k in u.dims) d[k] = (d[k] ?? 0) + u.dims[k] * p;
  for (const k in d) if (!d[k]) delete d[k];
  return d;
}
const sameDims = (a: Dims, b: Dims) => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};
const factor = (units: Term[]) => units.reduce((n, { u, p }) => n * u.f ** p, 1);
export const unitText = (units: Term[], lang: NumFmt = "de") => {
  const names: Record<string, [string, string]> = { d: ["Tage", "days"], wk: ["Wochen", "weeks"], mo: ["Monate", "months"], yr: ["Jahre", "years"] };
  const one: Record<string, [string, string]> = { d: ["Tag", "day"], wk: ["Woche", "week"], mo: ["Monat", "month"], yr: ["Jahr", "year"] };
  const i = lang === "de" ? 0 : 1;
  const show = ({ u, p }: Term, below: boolean) => {
    const n = u.id === "h:mm" ? "h" : (below ? one : names)[u.id]?.[i] ?? u.show;
    const a = Math.abs(p);
    return a === 1 ? n : `${n}${a === 2 ? "²" : a === 3 ? "³" : `^${a}`}`;
  };
  const up = units.filter((x) => x.p > 0).map((x) => show(x, false));
  const down = units.filter((x) => x.p < 0).map((x) => show(x, true));
  return `${up.join("·") || (down.length ? "1" : "")}${down.length ? `/${down.join("/")}` : ""}`;
};

type Rates = Map<string, number>; // "cur:$>cur:€" → factor
/** Convert a into the given units. Currencies use the rates written in the note itself. */
function convert(a: Num, to: Term[], rates: Rates): Num {
  if (a.units.length === 1 && to.length === 1 && a.units[0].u.offset != null && to[0].u.offset != null && a.units[0].p === 1) {
    const k = a.v * a.units[0].u.f + a.units[0].u.offset;
    return num((k - to[0].u.offset) / to[0].u.f, to);
  }
  let v = a.v;
  const da = dimsOf(a.units);
  const db = dimsOf(to);
  if (!sameDims(da, db)) {
    // Same shape apart from the currency? Then a rate line can bridge it.
    const ca = Object.keys(da).filter((k) => k.startsWith("cur:"));
    const cb = Object.keys(db).filter((k) => k.startsWith("cur:"));
    if (ca.length === 1 && cb.length === 1 && da[ca[0]] === db[cb[0]]) {
      const rest = { ...da, [cb[0]]: da[ca[0]] };
      delete rest[ca[0]];
      if (sameDims(rest, db)) {
        const r = rates.get(`${ca[0]}>${cb[0]}`);
        if (r == null) throw new Fail("rate", `${ca[0].slice(4)} → ${cb[0].slice(4)}`);
        v *= r ** da[ca[0]];
        return num((v * factor(a.units)) / factor(to), to);
      }
    }
    throw new Fail("units", `${unitText(a.units) || "1"} / ${unitText(to) || "1"}`);
  }
  return num((v * factor(a.units)) / factor(to), to);
}

/** Dates outside the years 1 to 9999 are typing errors ("heute + 100000000"), not results. */
function date(day: number): DateVal {
  if (!(day >= -719162 && day <= 2932896)) throw new Fail("syntax");
  return { t: "date", day };
}

function add(a: Value, b: Value, sign: 1 | -1, rates: Rates): Value {
  if (a.t === "date" && b.t === "date") {
    if (sign > 0) throw new Fail("units");
    return num(a.day - b.day, [{ u: DAY, p: 1 }]);
  }
  if (a.t === "date" || b.t === "date") {
    if (b.t === "date") {
      if (sign < 0) throw new Fail("units");
      return add(b, a, 1, rates);
    }
    const d = a as DateVal;
    if (b.pct) throw new Fail("units");
    if (!b.units.length) return date(d.day + sign * Math.round(b.v));
    if (b.units.length !== 1 || b.units[0].p !== 1) throw new Fail("units");
    const u = b.units[0].u;
    if ((u === MONTH || u === YEAR) && Number.isInteger(b.v)) return date(addMonths(d.day, sign * b.v * (u === YEAR ? 12 : 1)));
    return date(d.day + sign * Math.round(convert(b, [{ u: DAY, p: 1 }], rates).v));
  }
  if (b.pct && !a.pct) return { ...a, v: a.v * (1 + (sign * b.v) / 100) };
  if (a.pct && b.pct) return num(a.v + sign * b.v, [], true);
  if (a.pct) throw new Fail("units", "%");
  if (!b.units.length) return { ...a, v: a.v + sign * b.v };
  if (!a.units.length) return num(a.v + sign * b.v, b.units);
  if (a.units.length === 1 && a.units[0].u.offset != null) return { ...a, v: a.v + sign * (b.v * b.units[0].u.f) / a.units[0].u.f };
  // Clock times stay clock times: 38,5 h − 24:05 reads 14:25.
  const units = b.units.length === 1 && b.units[0].u === HM && sameDims(dimsOf(a.units), HM.dims) ? b.units : a.units;
  return num(convert(a, units, rates).v + sign * convert(b, units, rates).v, units);
}

const needNum = (a: Value): Num => {
  if (a.t !== "num") throw new Fail("units");
  return a;
};

function mul(x: Value, y: Value, sign: 1 | -1): Num {
  const a = needNum(x);
  const b = needNum(y);
  if (sign < 0 && b.v === 0) throw new Fail("zero");
  const av = a.pct ? a.v / 100 : a.v;
  const bv = b.pct ? b.v / 100 : b.v;
  if (a.pct && sign < 0 && !b.pct && !b.units.length) return num(a.v / b.v, [], true);
  if (a.pct && sign > 0 && !b.pct && !b.units.length && Number.isInteger(b.v) && !b.units.length) return num(a.v * 0.01 * b.v);
  let v = sign > 0 ? av * bv : av / bv;
  const out = a.units.map((t) => ({ ...t }));
  for (const t of b.units) {
    const p = t.p * sign;
    // Merge with a unit of the same kind (km with m, h with min), converting the number.
    const hit = out.find((o) => sameDims(o.u.dims, t.u.dims) && o.u.offset == null);
    if (hit) {
      v *= (t.u.f / hit.u.f) ** p;
      hit.p += p;
    } else out.push({ u: t.u, p });
  }
  const units = out.filter((t) => t.p !== 0);
  const d = dimsOf(units);
  // Leftovers of different units that cancel anyway (km/h × s): fold the factors into the number.
  if (!Object.keys(d).length) return num(v * factor(units));
  // Name what has a common name: kW·h is kWh, €·d/yr is €, km/h·h is km.
  if (units.length > 1) {
    if (sameDims(d, KWH.dims)) return num((v * factor(units)) / KWH.f, [{ u: KWH, p: 1 }]);
    const single = units.find((t) => t.p === 1 && sameDims(t.u.dims, d));
    if (single) return num((v * factor(units)) / single.u.f, [{ u: single.u, p: 1 }]);
    const len = d.length;
    const metre = findUnit("m")!;
    if (len > 0 && Object.keys(d).length === 1 && units.every((t) => t.p > 0)) return num((v * factor(units)) / metre.f ** len, [{ u: metre, p: len }]);
  }
  return num(v, units);
}

/* ---------- dates ---------- */
const DAYMS = 86400000;
const toDay = (y: number, m: number, d: number) => {
  const t = Date.UTC(y, m - 1, d);
  const x = new Date(t);
  return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? t / DAYMS : null;
};
function addMonths(day: number, n: number) {
  const d = new Date(day * DAYMS);
  const m = d.getUTCMonth() + n;
  const last = new Date(Date.UTC(d.getUTCFullYear(), m + 1, 0)).getUTCDate();
  return Date.UTC(d.getUTCFullYear(), m, Math.min(d.getUTCDate(), last)) / DAYMS;
}
export const today = () => {
  const n = new Date();
  return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / DAYMS;
};

/* ---------- tokens ---------- */
type Tok = { from: number; to: number } & (
  | { k: "val"; v: Value }
  | { k: "op"; op: "+" | "-" | "*" | "/" | "^" }
  | { k: "(" | ")" | "," }
  | { k: "of" | "on" | "off" }
  | { k: "conv"; units: Term[] | "%" }
  | { k: "fn"; fn: string }
  | { k: "ref"; v: Value; derived: boolean }
  | { k: "word" }
);

const FNS: Record<string, string> = {
  sqrt: "sqrt", wurzel: "sqrt", round: "round", runden: "round", abs: "abs", min: "min", max: "max", floor: "floor", abrunden: "floor", ceil: "ceil", aufrunden: "ceil",
  ln: "ln", log: "log", sin: "sin", cos: "cos", tan: "tan",
};
const WORD_OPS: Record<string, "+" | "-" | "*" | "/"> = { plus: "+", minus: "-", mal: "*", times: "*", x: "*", à: "*", á: "*", durch: "/", "÷": "/" };
const SUM = new Set(["summe", "sum", "zwischensumme", "subtotal"]);
const TOTAL = new Set(["gesamt", "total", "gesamtsumme"]);
const AVG = new Set(["schnitt", "durchschnitt", "mittelwert", "average", "avg", "mean"]);
const PREV = new Set(["davor", "vorher", "prev", "previous"]);
const TODAY = new Set(["heute", "today"]);
const DISCOUNT = new Set(["rabatt", "nachlass", "skonto", "discount", "off"]);

/** Number in the note's format. Without a clear decimal mark, three digits after the mark are thousands. */
export function readNumber(s: string, fmt: NumFmt): number {
  const [dec, th] = fmt === "de" ? [",", "."] : [".", ","];
  let t = s.replace(/['’\u00a0\u202f ]/g, "");
  const nd = t.split(dec).length - 1;
  const nt = t.split(th).length - 1;
  if (nd === 1 && (nt === 0 || t.lastIndexOf(dec) > t.lastIndexOf(th))) t = t.split(th).join("").replace(dec, ".");
  else if (nd === 0 && nt === 1 && !/^\d{1,3}\D\d{3}$/.test(t)) t = t.replace(th, "."); // "3.5" in a German note
  else if (nd >= 1 && nt === 1) t = t.split(dec).join("").replace(th, "."); // the other format
  else t = t.split(th).join("").split(dec).join("");
  return Number(t);
}

const NUM = /^\d+(?:[.,'’\u00a0\u202f]\d+)*(?:[.,]\d+)?/;
const WORD = /^[\p{L}°$€£¥µ][\p{L}\d°²³_$€£¥]*/u;

type Ctx = { fmt: NumFmt; vars: Map<string, { name: string; value: Value; derived: boolean }>; rates: Rates; refs: { sum: () => Num | null; total: () => Num | null; avg: () => Num | null; prev: () => Value | null }; now: number };

function readUnits(s: string, at: number): { units: Term[]; to: number } | null {
  const one = (i: number): { t: Term; to: number } | null => {
    const w = s.slice(i).match(/^(?:h:mm|hh:mm)(?![\p{L}])/u)?.[0] ?? s.slice(i).match(/^(?:[€$£¥]|°[CFcf]|[\p{L}]+[²³23]?)/u)?.[0];
    if (!w) return null;
    const u = findUnit(w) ?? findUnit(w.replace(/^°c$/, "°C").replace(/^°f$/, "°F"));
    if (!u || /^[\p{L}\d]/u.test(s.slice(i + w.length)) && !/^[€$£¥]/.test(w)) return null;
    let to = i + w.length;
    let p = 1;
    const e = s.slice(to).match(/^\^([23])/);
    if (e) {
      p = Number(e[1]);
      to += 2;
    }
    return { t: { u, p }, to };
  };
  const first = one(at);
  if (!first) return null;
  const units = [first.t];
  let to = first.to;
  for (;;) {
    const m = s.slice(to).match(/^\s*(?:\/|pro |per |je )\s*/i);
    if (!m) break;
    const n = one(to + m[0].length);
    if (!n) break;
    units.push({ u: n.t.u, p: -n.t.p });
    to = n.to;
  }
  return { units, to };
}

function tokenize(src: string, c: Ctx): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const push = (t: Tok) => {
    out.push(t);
    i = t.to;
  };
  const names = [...c.vars.keys()].sort((a, b) => b.length - a.length);
  const low = src.toLowerCase();
  while (i < src.length) {
    const rest = src.slice(i);
    const ws = rest.match(/^\s+/);
    if (ws) {
      i += ws[0].length;
      continue;
    }
    const prev = out[out.length - 1];
    // Dates and times first, they look like numbers.
    let m = rest.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?![\d.,])/) ;
    if (m) {
      const y = Number(m[3]) + (m[3].length === 2 ? 2000 : 0);
      const d = toDay(y, Number(m[2]), Number(m[1]));
      if (d != null) {
        push({ k: "val", v: { t: "date", day: d }, from: i, to: i + m[0].length });
        continue;
      }
    }
    m = rest.match(/^(\d{4})-(\d{2})-(\d{2})(?!\d)/);
    if (m) {
      const d = toDay(+m[1], +m[2], +m[3]);
      if (d != null) {
        push({ k: "val", v: { t: "date", day: d }, from: i, to: i + m[0].length });
        continue;
      }
    }
    m = rest.match(/^(\d{1,3}):([0-5]\d)(?![\d:])(\s*(?:h|Uhr|Std)(?![\p{L}]))?/u);
    if (m) {
      push({ k: "val", v: num(Number(m[1]) + Number(m[2]) / 60, [{ u: HM, p: 1 }]), from: i, to: i + m[0].length });
      continue;
    }
    // A variable (names may contain spaces), longest first.
    const nm = names.find((n) => low.startsWith(n, i) && !/^[\p{L}\d_]/u.test(src.slice(i + n.length)) && !/[\p{L}\d_]$/u.test(src.slice(0, i)));
    if (nm) {
      const v = c.vars.get(nm)!;
      push({ k: "ref", v: v.value, derived: v.derived, from: i, to: i + nm.length });
      continue;
    }
    m = rest.match(NUM);
    if (m) {
      let to = i + m[0].length;
      let v = readNumber(m[0], c.fmt);
      const from = i;
      const big = src.slice(to).match(/^\s?(k|Tsd\.?|Mio\.?|Mrd\.?|million|billion|Millionen|Milliarden|Tausend)(?![\p{L}])/u);
      if (big) {
        const b = big[1].toLowerCase();
        v *= /^(k|tsd|tausend)/.test(b) ? 1e3 : /^(mrd|billion|milliarden)/.test(b) ? 1e9 : 1e6;
        to += big[0].length;
      }
      const pc = src.slice(to).match(/^\s*(?:%|Prozent(?![\p{L}])|percent(?![\p{L}]))/iu);
      if (pc) {
        push({ k: "val", v: num(v, [], true), from, to: to + pc[0].length });
        continue;
      }
      const sp = src.slice(to).match(/^\s*/)![0].length;
      const un = readUnits(src, to + sp);
      // "5 in cm": here "in" converts, it is not inches.
      const isConv = un && /^in\s(?!\s*in\b)/i.test(src.slice(to + sp)) && (c.fmt === "de" || readUnits(src, to + sp + 3 + src.slice(to + sp + 3).match(/^\s*/)![0].length));
      if (un && !isConv) {
        push({ k: "val", v: num(v, un.units), from, to: un.to });
        continue;
      }
      push({ k: "val", v: num(v), from, to });
      continue;
    }
    // Currency in front of the number: "$ 20", "€5", "EUR 12".
    m = rest.match(/^([$€£¥]|EUR|USD|CHF|GBP)\s?(?=\d)/);
    if (m) {
      const n = src.slice(i + m[0].length).match(NUM)!;
      const to = i + m[0].length + n[0].length;
      push({ k: "val", v: num(readNumber(n[0], c.fmt), [{ u: findUnit(m[1])!, p: 1 }]), from: i, to });
      continue;
    }
    const ch = rest[0];
    if ("+-−–*×·/:÷^".includes(ch) && !(ch === ":" && !/\d\s*$/.test(src.slice(0, i)))) {
      const op = ch === "−" || ch === "–" ? "-" : ch === "×" || ch === "·" ? "*" : ch === ":" || ch === "÷" ? "/" : (ch as "+");
      if (ch === "*" && rest[1] === "*") push({ k: "op", op: "^", from: i, to: i + 2 });
      else push({ k: "op", op, from: i, to: i + 1 });
      continue;
    }
    if (ch === "(" || ch === ")") {
      push({ k: ch, from: i, to: i + 1 });
      if (ch === ")") {
        const sp = src.slice(i).match(/^\s*/)![0].length;
        const un = /^in\s/i.test(src.slice(i + sp)) ? null : readUnits(src, i + sp);
        if (un) {
          out.push({ k: "op", op: "*", from: i, to: i });
          push({ k: "val", v: num(1, un.units), from: i + sp, to: un.to });
        }
      }
      continue;
    }
    if (ch === "," || ch === ";") {
      push({ k: ",", from: i, to: i + 1 });
      continue;
    }
    if (ch === "√") {
      push({ k: "fn", fn: "sqrt", from: i, to: i + 1 });
      continue;
    }
    const w = rest.match(WORD)?.[0];
    if (!w) {
      push({ k: "word", from: i, to: i + 1 });
      continue;
    }
    const lw = w.toLowerCase();
    const end = i + w.length;
    const span = { from: i, to: end };
    const conv = /^(in|to|als|as|nach)$/.test(lw) ? src.slice(end).match(/^\s+/) : null;
    if (conv && out.some((t) => t.k === "val" || t.k === "ref")) {
      const at = end + conv[0].length;
      if (/^(%|prozent|percent)/i.test(src.slice(at))) {
        push({ k: "conv", units: "%", from: i, to: at + src.slice(at).match(/^(%|prozent|percent)/i)![0].length });
        continue;
      }
      const un = readUnits(src, at);
      // Only at the end of the thought: "in m" followed by more prose is prose.
      if (un && /^[\s=)?.!]*$/.test(src.slice(un.to))) {
        push({ k: "conv", units: un.units, from: i, to: un.to });
        continue;
      }
    }
    if (Object.hasOwn(FNS, lw) && /^\s*\(/.test(src.slice(end))) push({ k: "fn", fn: FNS[lw], ...span });
    else if (Object.hasOwn(WORD_OPS, lw)) push({ k: "op", op: WORD_OPS[lw], ...span });
    else if (lw === "geteilt") push({ k: "word", ...span });
    else if (lw === "pi" || w === "π") push({ k: "val", v: num(Math.PI), ...span });
    else if (TODAY.has(lw)) push({ k: "val", v: { t: "date", day: c.now }, ...span });
    else if (SUM.has(lw) || TOTAL.has(lw) || AVG.has(lw) || PREV.has(lw)) {
      const v = SUM.has(lw) ? c.refs.sum() : TOTAL.has(lw) ? c.refs.total() : AVG.has(lw) ? c.refs.avg() : c.refs.prev();
      push(v ? { k: "ref", v, derived: true, ...span } : { k: "word", ...span });
    } else if ((lw === "von" || lw === "of" || lw === "vom") && isPct(prev)) push({ k: "of", ...span });
    else if ((lw === "auf" || lw === "on") && lastKept(out, isPct)) {
      // "20 % Rabatt auf 80 €" takes off, "19 % auf 80 €" adds.
      const words = out.slice(out.findLastIndex(isPct) + 1).map((t) => low.slice(t.from, t.to));
      push({ k: words.some((x) => DISCOUNT.has(x)) ? "off" : "on", ...span });
    } else push({ k: "word", ...span });
  }
  return out;
}
const isPct = (t?: Tok) => !!t && (t.k === "val" || t.k === "ref") && t.v.t === "num" && !!t.v.pct;
const lastKept = (out: Tok[], f: (t: Tok) => boolean) => {
  const l = out.findLast((t) => t.k !== "word");
  return !!l && f(l);
};

/* ---------- cleaning and parsing ---------- */
const isOperand = (t?: Tok) => !!t && (t.k === "val" || t.k === "ref");
const startsOperand = (t?: Tok) => !!t && (isOperand(t) || t.k === "(" || t.k === "fn");
const endsOperand = (t?: Tok) => !!t && (isOperand(t) || t.k === ")");

/** Drop label words and operators that belong to prose ("E-Mail", "Miete (Juni)"). */
function clean(raw: Tok[]): Tok[] {
  let t = raw.map((x, i) => ({ x, i }));
  t = t.filter(({ x }) => x.k !== "word");
  for (let changed = true; changed; ) {
    changed = false;
    const next = t.filter(({ x, i }, j) => {
      const p = t[j - 1];
      const n = t[j + 1];
      let ok = true;
      if (x.k === "op") {
        const unary = x.op === "-" && !endsOperand(p?.x) && startsOperand(n?.x) && n.i === i + 1;
        ok = unary || (endsOperand(p?.x) && (startsOperand(n?.x) || (n?.x.k === "op" && n.x.op === "-")));
      } else if (x.k === "(") ok = n != null && n.x.k !== ")" && t.slice(j).some((y) => y.x.k === ")");
      else if (x.k === ")") ok = p != null && p.x.k !== "(" && t.slice(0, j).some((y) => y.x.k === "(");
      else if (x.k === "of" || x.k === "on" || x.k === "off") ok = endsOperand(p?.x) && startsOperand(n?.x);
      else if (x.k === "conv") ok = endsOperand(p?.x);
      else if (x.k === "ref") ok = !(n && n.x.k === "val"); // "Miete 500 €": here the name is only a label
      else if (x.k === ",") ok = endsOperand(p?.x) && startsOperand(n?.x);
      if (!ok) changed = true;
      return ok;
    });
    t = next;
  }
  return t.map(({ x }) => x);
}

const PREC = { "+": 1, "-": 1, "*": 2, "/": 2, "^": 4 } as const;

function parse(toks: Tok[], c: Ctx): Value {
  let i = 0;
  const peek = () => toks[i];
  const pow = (a: Value, b: Value): Value => {
    const x = needNum(a);
    const y = needNum(b);
    if (y.units.length) throw new Fail("units");
    return num(x.v ** y.v, x.units.map((t) => ({ ...t, p: t.p * y.v })));
  };
  const primary = (): Value => {
    const t = toks[i++];
    if (!t) throw new Fail("syntax");
    if (t.k === "val" || t.k === "ref") return t.v;
    if (t.k === "op" && t.op === "-") {
      const v = needNum(expr(3));
      return { ...v, v: -v.v };
    }
    if (t.k === "(") {
      const v = expr(0);
      if (peek()?.k === ")") i++;
      return v;
    }
    if (t.k === "fn") {
      const args: Num[] = [];
      if (peek()?.k === "(") {
        i++;
        args.push(needNum(expr(0)));
        while (peek()?.k === ",") {
          i++;
          args.push(needNum(expr(0)));
        }
        if (peek()?.k === ")") i++;
      } else args.push(needNum(primary()));
      return call(t.fn, args, c.rates);
    }
    throw new Fail("syntax");
  };
  const expr = (min: number): Value => {
    let l = primary();
    for (;;) {
      const t = peek();
      if (!t) return l;
      if (t.k === "op") {
        const p = PREC[t.op];
        if (p < min) return l;
        i++;
        const r = expr(t.op === "^" ? p : p + 1);
        l = t.op === "+" || t.op === "-" ? add(l, r, t.op === "+" ? 1 : -1, c.rates) : t.op === "^" ? pow(l, r) : mul(l, r, t.op === "*" ? 1 : -1);
      } else if (t.k === "of" || t.k === "on" || t.k === "off") {
        if (min > 2) return l;
        i++;
        const r = needNum(expr(3));
        const p = needNum(l).v / 100;
        l = { ...r, v: t.k === "of" ? r.v * p : r.v * (t.k === "on" ? 1 + p : 1 - p) };
      } else if (t.k === "conv") {
        if (min > 0) return l;
        i++;
        const a = needNum(l);
        l = t.units === "%" ? (a.units.length ? fail("units") : num(a.pct ? a.v : a.v * 100, [], true)) : a.units.length ? convert(a, t.units, c.rates) : num(a.v, t.units);
      } else return l;
    }
  };
  const v = expr(0);
  if (i < toks.length) throw new Fail(toks[i].k === ")" || toks[i].k === "," ? "syntax" : "operator");
  return v;
}
const fail = (p: Problem): never => {
  throw new Fail(p);
};

function call(fn: string, a: Num[], rates: Rates): Num {
  const [x] = a;
  const plain = () => (x.units.length ? fail("units") : x.pct ? x.v / 100 : x.v);
  switch (fn) {
    case "sqrt": return num(Math.sqrt(x.v), x.units.map((t) => ({ ...t, p: t.p / 2 })));
    case "abs": return { ...x, v: Math.abs(x.v) };
    case "floor": return { ...x, v: Math.floor(x.v) };
    case "ceil": return { ...x, v: Math.ceil(x.v) };
    case "round": {
      const f = 10 ** (a[1]?.v ?? 0);
      return { ...x, v: Math.round((x.v + Number.EPSILON * Math.sign(x.v)) * f) / f };
    }
    case "min":
    case "max": {
      const vs = a.map((y) => (y.units.length && x.units.length ? convert(y, x.units, rates).v : y.v));
      return { ...x, v: fn === "min" ? Math.min(...vs) : Math.max(...vs) };
    }
    case "ln": return num(Math.log(plain()));
    case "log": return num(Math.log10(plain()));
    case "sin": return num(Math.sin(plain()));
    case "cos": return num(Math.cos(plain()));
    default: return num(Math.tan(plain()));
  }
}

/** "Position 3 Kabel 12,90 €": with loose numbers in front, the amount at the end is what counts. */
function amountAtEnd(t: Tok[]): Tok[] | null {
  if (!t.every((x) => x.k === "val" || x.k === ",")) return null;
  const vals = t.filter((x) => x.k === "val") as Extract<Tok, { k: "val" }>[];
  const last = vals[vals.length - 1];
  const money = (v: Value) => v.t === "num" && v.units.some((u) => u.u.currency);
  return money(last.v) && vals.slice(0, -1).every((x) => x.v.t === "date" || (!x.v.units.length && !x.v.pct)) ? [last] : null;
}

/* ---------- the sheet ---------- */
function sumUp(vals: Value[], rates: Rates): Num | null {
  const nums = vals.filter((v): v is Num => v.t === "num" && !v.pct);
  if (!nums.length) return null;
  // Plain numbers join the first unit; lines that do not fit are left out of a subtotal.
  let acc: Num = nums[0];
  for (const n of nums.slice(1)) {
    try {
      acc = add(acc, n, 1, rates) as Num;
    } catch {
      throw new Fail("units", `${unitText(acc.units) || "1"} / ${unitText(n.units) || "1"}`);
    }
  }
  return acc;
}

export function evaluate(text: string, fmt: NumFmt, now = today()): Sheet {
  const lines: Line[] = [];
  const vars: Ctx["vars"] = new Map();
  const rates: Rates = new Map();
  const own = (l: Line) => l.kind === "value" && !l.derived && !l.definition;

  for (const raw of text.split("\n")) {
    const noTokens = { tokens: [] as Span[] };
    if (!raw.trim()) {
      lines.push({ kind: "empty", ...noTokens });
      continue;
    }
    if (/^\s*#/.test(raw)) {
      lines.push({ kind: "heading", ...noTokens });
      continue;
    }
    const cut = raw.search(/(^|\s)\/\//);
    let body = (cut >= 0 ? raw.slice(0, cut) : raw).replace(/[=\s]+$/, "");
    if (!body.trim()) {
      lines.push({ kind: "note", ...noTokens });
      continue;
    }
    let name: string | undefined;
    let definition = false;
    let off = 0;
    const tokens: Span[] = [];
    const rate = body.match(/^(\s*1\s*[^=\d]+)=(.+)$/);
    const d = body.match(/^\s*([\p{L}_][\p{L}\d_ .-]*?)\s*(=|:)(?!\d)(?=\s|\S)/u);
    if (d && !rate) {
      name = d[1].trim();
      definition = d[2] === "=";
      off = d[0].length;
      const at = body.indexOf(name);
      tokens.push({ from: at, to: at + name.length, role: "name" });
      body = body.slice(off);
    }
    const since = () => {
      const from = lines.findLastIndex((l) => l.kind === "heading" || !!(l as { subtotal?: boolean }).subtotal) + 1;
      return lines.slice(from).filter(own).map((l) => l.value!);
    };
    const c: Ctx = {
      fmt,
      vars,
      rates,
      now,
      refs: {
        // Right after a subtotal there is nothing new to add up: "38 h - sum" means that subtotal.
        sum: () => {
          const last = lines.findLast((l) => l.kind === "value") as (Line & { subtotal?: boolean }) | undefined;
          return sumUp(since(), rates) ?? (last?.subtotal && last.value?.t === "num" ? last.value : null);
        },
        total: () => sumUp(lines.filter(own).map((l) => l.value!), rates),
        avg: () => {
          const v = since().filter((x) => x.t === "num" && !x.pct);
          const s = sumUp(v, rates);
          return s && { ...s, v: s.v / v.length };
        },
        prev: () => lines.findLast((l) => l.kind === "value")?.value ?? null,
      },
    };
    try {
      if (rate) {
        const a = parse(clean(tokenize(rate[1], c)), c);
        const b = parse(clean(tokenize(rate[2], c)), c);
        const ca = a.t === "num" && a.units.length === 1 && a.units[0].u.currency ? Object.keys(a.units[0].u.dims)[0] : null;
        const cb = b.t === "num" && b.units.length === 1 && b.units[0].u.currency ? Object.keys(b.units[0].u.dims)[0] : null;
        if (ca && cb && ca !== cb && b.t === "num" && a.t === "num" && b.v > 0) {
          const r = (b.v * b.units[0].u.f) / (a.v * a.units[0].u.f);
          rates.set(`${ca}>${cb}`, r);
          rates.set(`${cb}>${ca}`, 1 / r);
          lines.push({ kind: "value", value: b, definition: true, tokens: [] });
          continue;
        }
      }
      const raws = tokenize(body, c);
      let toks = clean(raws);
      for (const t of toks) {
        const role: Span["role"] = t.k === "val" ? "num" : t.k === "ref" ? "var" : t.k === "fn" ? "fn" : t.k === "conv" ? "unit" : "op";
        if (t.to > t.from) tokens.push({ from: t.from + off, to: t.to + off, role });
      }
      if (!toks.length) {
        lines.push({ kind: "note", tokens: [] });
        continue;
      }
      toks = amountAtEnd(toks) ?? toks;
      const value = parse(toks, c);
      if (value.t === "num" && !Number.isFinite(value.v)) throw new Fail("syntax");
      const derived = toks.some((t) => t.k === "ref" && t.derived);
      const line: Line & { subtotal?: boolean } = { kind: "value", value, name, definition, derived, tokens };
      if (toks.length === 1 && toks[0].k === "ref" && [...SUM, ...TOTAL].some((w) => raw.toLowerCase().includes(w))) line.subtotal = true;
      lines.push(line);
      // "summe: …" would hide the keyword, so keywords never become names.
      if (name && !SUM.has(name.toLowerCase()) && !TOTAL.has(name.toLowerCase())) vars.set(name.toLowerCase(), { name, value, derived: !definition || derived });
    } catch (e) {
      if (!(e instanceof Fail)) throw e;
      lines.push({ kind: "problem", problem: e.problem, detail: e.detail, name, definition, tokens });
    }
  }

  // Totals per kind of unit, so 300 € and 5 h stand side by side.
  const totals: Num[] = [];
  for (const l of lines.filter(own)) {
    const v = l.value!;
    if (v.t !== "num" || v.pct) continue;
    const i = totals.findIndex((t) => {
      try {
        convert(v, t.units, rates);
        return true;
      } catch {
        return false;
      }
    });
    if (i < 0) totals.push(v);
    else totals[i] = { ...totals[i], v: totals[i].v + convert(v, totals[i].units, rates).v };
  }
  return { lines, totals, vars: [...vars.values()].map(({ name, value }) => ({ name, value })) };
}

/** Value as text in the note's number format. decimals < 0 means "as many as needed, up to 4". */
export function formatValue(v: Value, fmt: NumFmt, decimals = -1): string {
  const loc = fmt === "de" ? "de-DE" : "en-US";
  if (v.t === "date") return new Intl.DateTimeFormat(loc, { weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" }).format(v.day * DAYMS);
  const money = v.units.some((t) => t.u.currency);
  const opts: Intl.NumberFormatOptions = decimals >= 0 ? { minimumFractionDigits: decimals, maximumFractionDigits: decimals } : money ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 4 };
  if (v.units.length === 1 && v.units[0].u === HM && v.units[0].p === 1) {
    const m = Math.round(Math.abs(v.v) * 60);
    return `${v.v < 0 ? "−" : ""}${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")} h`;
  }
  // A tiny result must not look like zero.
  const tiny = decimals < 0 && !money && v.v !== 0 && Math.abs(v.v) < 0.001;
  const n = (tiny ? new Intl.NumberFormat(loc, { maximumSignificantDigits: 4 }) : new Intl.NumberFormat(loc, opts)).format(Object.is(v.v, -0) ? 0 : v.v);
  if (v.pct) return `${n} %`;
  const single = Math.abs(v.v) === 1 && v.units.length === 1 && v.units[0].p === 1;
  const one: Record<string, [string, string]> = { d: ["Tag", "day"], wk: ["Woche", "week"], mo: ["Monat", "month"], yr: ["Jahr", "year"] };
  const u = single && one[v.units[0].u.id] ? one[v.units[0].u.id][fmt === "de" ? 0 : 1] : unitText(v.units, fmt);
  if (fmt === "en" && u.length === 1 && "$£€¥".includes(u)) return `${v.v < 0 ? "-" : ""}${u}${n.replace("-", "")}`;
  return u ? `${n} ${u}` : n;
}
export const rawValue = (v: Value) => (v.t === "date" ? new Date(v.day * DAYMS).toISOString().slice(0, 10) : String(Math.round(v.v * 1e10) / 1e10));
export { WEEK };
