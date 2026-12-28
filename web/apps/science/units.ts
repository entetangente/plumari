/** Units as factors to SI base units with their dimension. Pure functions, no DOM. */
export type Dim = readonly number[];
/** f and off lead to SI: value * f + off. */
export type Unit = { text: string; f: number; d: Dim; off?: number };

const BASE = ["m", "kg", "s", "A", "K", "mol", "cd"] as const;
export const NONE: Dim = [0, 0, 0, 0, 0, 0, 0];
const D = (o: Partial<Record<(typeof BASE)[number], number>>): Dim => BASE.map((b) => o[b] ?? 0);

export const times = (a: Dim, b: Dim, p = 1): Dim => a.map((x, i) => x + b[i] * p);
export const power = (a: Dim, p: number): Dim => a.map((x) => x * p);
export const same = (a: Dim, b: Dim) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
export const isNone = (a: Dim) => same(a, NONE);

const N = D({ kg: 1, m: 1, s: -2 }), J = D({ kg: 1, m: 2, s: -2 }), W = D({ kg: 1, m: 2, s: -3 }), PA = D({ kg: 1, m: -1, s: -2 });
const C = D({ A: 1, s: 1 }), V = D({ kg: 1, m: 2, s: -3, A: -1 }), OHM = D({ kg: 1, m: 2, s: -3, A: -2 });
const L3 = D({ m: 3 }), S1 = D({ s: 1 }), HZ = D({ s: -1 }), GY = D({ m: 2, s: -2 });

type Def = { f: number; d: Dim; pre?: boolean; off?: number };
const U: Record<string, Def> = {
  m: { f: 1, d: D({ m: 1 }), pre: true }, g: { f: 1e-3, d: D({ kg: 1 }), pre: true }, s: { f: 1, d: S1, pre: true }, A: { f: 1, d: D({ A: 1 }), pre: true },
  K: { f: 1, d: D({ K: 1 }), pre: true }, mol: { f: 1, d: D({ mol: 1 }), pre: true }, cd: { f: 1, d: D({ cd: 1 }), pre: true },
  Hz: { f: 1, d: HZ, pre: true }, N: { f: 1, d: N, pre: true }, Pa: { f: 1, d: PA, pre: true }, J: { f: 1, d: J, pre: true }, W: { f: 1, d: W, pre: true },
  C: { f: 1, d: C, pre: true }, V: { f: 1, d: V, pre: true }, F: { f: 1, d: D({ kg: -1, m: -2, s: 4, A: 2 }), pre: true }, "Ω": { f: 1, d: OHM, pre: true }, Ohm: { f: 1, d: OHM, pre: true }, ohm: { f: 1, d: OHM },
  S: { f: 1, d: power(OHM, -1), pre: true }, Wb: { f: 1, d: D({ kg: 1, m: 2, s: -2, A: -1 }), pre: true }, T: { f: 1, d: D({ kg: 1, s: -2, A: -1 }), pre: true }, H: { f: 1, d: D({ kg: 1, m: 2, s: -2, A: -2 }), pre: true },
  lm: { f: 1, d: D({ cd: 1 }), pre: true }, lx: { f: 1, d: D({ cd: 1, m: -2 }), pre: true }, Bq: { f: 1, d: HZ, pre: true }, Gy: { f: 1, d: GY, pre: true }, Sv: { f: 1, d: GY, pre: true }, kat: { f: 1, d: D({ mol: 1, s: -1 }), pre: true },
  l: { f: 1e-3, d: L3, pre: true }, L: { f: 1e-3, d: L3, pre: true }, bar: { f: 1e5, d: PA, pre: true }, eV: { f: 1.602176634e-19, d: J, pre: true }, cal: { f: 4.184, d: J, pre: true }, Wh: { f: 3600, d: J, pre: true }, Ah: { f: 3600, d: C, pre: true },
  t: { f: 1e3, d: D({ kg: 1 }) }, u: { f: 1.66053906892e-27, d: D({ kg: 1 }), pre: false }, Da: { f: 1.66053906892e-27, d: D({ kg: 1 }), pre: true },
  min: { f: 60, d: S1 }, h: { f: 3600, d: S1 }, d: { f: 86400, d: S1 }, a: { f: 31557600, d: S1 }, ha: { f: 1e4, d: D({ m: 2 }) },
  atm: { f: 101325, d: PA }, mmHg: { f: 133.322387415, d: PA }, Torr: { f: 101325 / 760, d: PA }, PS: { f: 735.49875, d: W }, M: { f: 1e3, d: D({ mol: 1, m: -3 }), pre: false }, mM: { f: 1, d: D({ mol: 1, m: -3 }) }, "Å": { f: 1e-10, d: D({ m: 1 }) },
  ly: { f: 9.4607304725808e15, d: D({ m: 1 }) }, Lj: { f: 9.4607304725808e15, d: D({ m: 1 }) }, AE: { f: 149597870700, d: D({ m: 1 }) }, dpt: { f: 1, d: D({ m: -1 }) }, VA: { f: 1, d: W },
  rad: { f: 1, d: NONE, pre: true }, sr: { f: 1, d: NONE }, "°": { f: Math.PI / 180, d: NONE }, "%": { f: 0.01, d: NONE }, "‰": { f: 0.001, d: NONE },
  "°C": { f: 1, d: D({ K: 1 }), off: 273.15 }, "°F": { f: 5 / 9, d: D({ K: 1 }), off: 459.67 * (5 / 9) },
};
const PRE: Record<string, number> = { P: 1e15, T: 1e12, G: 1e9, M: 1e6, k: 1e3, h: 1e2, da: 10, d: 1e-1, c: 1e-2, m: 1e-3, "µ": 1e-6, n: 1e-9, p: 1e-12, f: 1e-15, a: 1e-18 };

/** One unit symbol, with or without a prefix. */
export function symbol(raw: string): Def | null {
  const s = raw.replace(/\u03bc/g, "µ").replace(/\u2126/g, "Ω").replace(/\u212b/g, "Å");
  if (Object.hasOwn(U, s)) return U[s];
  for (const p of [s.slice(0, 2), s.slice(0, 1)]) {
    const rest = s.slice(p.length);
    if (Object.hasOwn(PRE, p) && Object.hasOwn(U, rest) && U[rest].pre) return { f: PRE[p] * U[rest].f, d: U[rest].d };
  }
  return null;
}

const SUP: Record<string, string> = { "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4", "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9", "⁻": "-", "⁺": "+" };
/** Raised digits as "^…", so that everything is read in one way. */
export const flat = (s: string) => s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]+/g, (m) => `^${[...m].map((c) => SUP[c]).join("")}`);
export const raised = (n: number | string) => [...String(n).replace("-", "⁻")].map((c) => Object.keys(SUP).find((k) => SUP[k] === c) ?? c).join("");

/** "kg·m/s²", "J/(mol·K)", "m s^-2", "1/s". Reads from left to right as the SI brochure asks; null when a part is unknown. */
export function parseUnit(raw: string): Unit | null {
  const s = flat(raw.trim()).replace(/\*\*/g, "^").replace(/[−–]/g, "-");
  if (!s || s === "1") return { text: s, f: 1, d: NONE };
  let i = 0;
  const skip = () => { while (s[i] === " " || s[i] === "\u00a0" || s[i] === "\u202f") i++; };
  const exponent = (): number | null => {
    const m = /^(?:\^\s*(?:\(\s*(-?\d+(?:\/\d+)?)\s*\)|(-?\d+))|(-?[1-9]))(?![\d.,])/.exec(s.slice(i));
    if (!m) return 1;
    i += m[0].length;
    const [a, b] = (m[1] ?? m[2] ?? m[3]).split("/");
    return b === undefined ? +a : +b ? +a / +b : null;
  };
  let parts = 0, off: number | undefined;
  const atom = (): { f: number; d: Dim } | null => {
    skip();
    let base: { f: number; d: Dim };
    if (s[i] === "(") {
      i++;
      const x = product();
      skip();
      if (!x || s[i] !== ")") return null;
      i++;
      base = x;
    } else if (s[i] === "1" && !/^1\d/.test(s.slice(i))) {
      i++;
      return { f: 1, d: NONE };
    } else {
      const m = /^(?:°[CF]?|%|‰|[\p{L}Ω]+)/u.exec(s.slice(i));
      const hit = m && symbol(m[0]);
      if (!hit) return null;
      i += m[0].length;
      parts++;
      if (hit.off) off = hit.off;
      base = hit;
    }
    const p = exponent();
    if (p === null) return null;
    if (p !== 1) parts++;
    return { f: base.f ** p, d: power(base.d, p) };
  };
  const product = (): { f: number; d: Dim } | null => {
    let a = atom();
    while (a) {
      skip();
      const c = s[i];
      if (c === undefined || c === ")") return a;
      const div = c === "/" || c === ":";
      if (div || "·*×⋅".includes(c)) i++;
      const b = atom();
      if (!b) return null;
      const p = div ? -1 : 1;
      a = { f: a.f * b.f ** p, d: times(a.d, b.d, p) };
      if (div) parts++;
    }
    return null;
  };
  const out = product();
  skip();
  if (!out || i < s.length) return null;
  // Only a temperature on its own starts at another zero; in J/°C it is a step.
  return { text: raw.trim(), f: out.f, d: out.d, ...(off !== undefined && parts === 1 ? { off } : {}) };
}

/** "kg·m/s²" */
export function dimText(d: Dim): string {
  const one = (i: number, p: number) => `${BASE[i]}${p === 1 ? "" : Number.isInteger(p) ? raised(p) : `^${+p.toFixed(3)}`}`;
  const order = [1, 0, 2, 3, 4, 5, 6].filter((i) => Math.abs(d[i]) > 1e-9);
  const up = order.filter((i) => d[i] > 0).map((i) => one(i, d[i]));
  const down = order.filter((i) => d[i] < 0).map((i) => one(i, -d[i]));
  if (!up.length && !down.length) return "1";
  return `${up.join("·") || "1"}${down.length ? `/${down.length > 1 ? `(${down.join("·")})` : down[0]}` : ""}`;
}
const NAMED: [string, Dim][] = [["N", N], ["J", J], ["W", W], ["Pa", PA], ["C", C], ["V", V], ["Ω", OHM], ["F", U.F.d], ["T", U.T.d], ["Wb", U.Wb.d], ["H", U.H.d], ["S", U.S.d], ["Hz", HZ], ["V/m", times(V, D({ m: 1 }), -1)], ["J/K", times(J, D({ K: 1 }), -1)], ["J/mol", times(J, D({ mol: 1 }), -1)], ["J/(mol·K)", times(J, D({ mol: 1, K: 1 }), -1)], ["J/(kg·K)", times(J, D({ kg: 1, K: 1 }), -1)]];
export const nameOf = (d: Dim) => NAMED.find(([, x]) => same(x, d))?.[0];

export const toSI = (v: number, u: Unit) => v * u.f + (u.off ?? 0);
export const fromSI = (v: number, u: Unit) => (v - (u.off ?? 0)) / u.f;
