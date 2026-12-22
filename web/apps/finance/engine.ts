/** Loan and savings maths. Money is rounded to cents every month, the way a bank statement does it. */
import { cents as c2, parseNum } from "@/lib/number";

export type LoanSolve = "payment" | "term" | "repay";
export type OneOff = { month: number; amount: number };
export type Loan = {
  amount: number;
  /** nominal rate per year, percent */
  rate: number;
  /** which value is given: monthly payment, term in years, or first-year repayment in percent */
  by: LoanSolve;
  payment: number;
  years: number;
  repay: number;
  /** end of the fixed rate in years, 0 = none */
  fixed: number;
  /** extra payment each year, made with every 12th instalment */
  extra: number;
  once: OneOff[];
  /** first instalment, YYYY-MM */
  start: string;
  /** instalments already paid before this plan begins, so that yearly extra payments keep their month */
  offset?: number;
};
export type Month = { n: number; payment: number; interest: number; principal: number; extra: number; left: number };
export type LoanResult = { payment: number; months: Month[]; interest: number; extra: number; total: number; leftAtFixed: number | null; error: "never" | "input" | null };

export const annuity = (amount: number, rate: number, months: number) => {
  const i = rate / 1200;
  return i === 0 ? amount / months : (amount * i) / (1 - (1 + i) ** -months);
};

export function loan(l: Loan): LoanResult {
  const none: LoanResult = { payment: 0, months: [], interest: 0, extra: 0, total: 0, leftAtFixed: null, error: "input" };
  if (!(l.amount > 0) || !(l.rate >= 0) || l.rate > 100) return none;
  const i = l.rate / 1200;
  const n = Math.round(l.years * 12);
  if (l.by === "term" && !(n > 0 && n <= 1200)) return none;
  const payment = c2(l.by === "payment" ? l.payment : l.by === "term" ? annuity(l.amount, l.rate, n) : (l.amount * (l.rate + l.repay)) / 1200);
  if (!(payment > 0)) return none;
  // The first instalment has to cover more than the interest, unless extra payments help.
  const once = new Map<number, number>();
  for (const o of l.once) if (o.month > 0 && o.amount > 0) once.set(o.month, (once.get(o.month) ?? 0) + o.amount);
  const months: Month[] = [];
  let left = l.amount, interest = 0, extra = 0;
  while (left > 0.004) {
    if (months.length >= 1200) return { ...none, payment, error: "never" };
    const k = months.length + 1;
    const int = c2(left * i);
    // With a fixed term the last instalment takes whatever cents rounding left over.
    const last = l.by === "term" && k >= n && left + int - payment < payment;
    const pay = last ? c2(left + int) : Math.min(payment, c2(left + int));
    const principal = c2(pay - int);
    let rest = c2(left - principal);
    const plus = Math.min(rest, c2(((k + (l.offset ?? 0)) % 12 === 0 && l.extra > 0 ? l.extra : 0) + (once.get(k) ?? 0)));
    rest = c2(rest - plus);
    if (rest >= left && !(l.extra > 0) && ![...once.keys()].some((m) => m > k)) return { ...none, payment, error: "never" };
    interest += int;
    extra += plus;
    left = rest;
    months.push({ n: k, payment: pay, interest: int, principal, extra: plus, left });
  }
  const f = Math.round(l.fixed * 12);
  return { payment, months, interest: c2(interest), extra: c2(extra), total: c2(months.reduce((a, m) => a + m.payment + m.extra, 0)), leftAtFixed: f > 0 ? (months[f - 1]?.left ?? 0) : null, error: null };
}

/** Payment after the fixed rate ends, so that the loan is still paid off on the planned date. */
export function afterFixed(l: Loan, r: LoanResult, rate: number): number | null {
  const f = Math.round(l.fixed * 12), left = r.months.length - f;
  if (!r.leftAtFixed || left <= 0 || !(rate >= 0) || rate > 100) return null;
  const next = (payment: number): Loan => ({ ...l, amount: r.leftAtFixed!, rate, by: "payment", payment, fixed: 0, offset: (l.offset ?? 0) + f, once: l.once.map((o) => ({ ...o, month: o.month - f })) });
  // Searched in whole cents: the smallest payment that still meets the date.
  let lo = 0, hi = Math.ceil(r.leftAtFixed * (1 + rate / 1200) * 100) + 1;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2), x = loan(next(mid / 100));
    if (x.error || x.months.length > left) lo = mid;
    else hi = mid;
  }
  return hi / 100;
}

export type SaveSolve = "final" | "monthly" | "years" | "rate";
export type Saving = {
  solve: SaveSolve;
  start: number;
  monthly: number;
  /** effective return per year, percent */
  rate: number;
  years: number;
  goal: number;
  /** monthly amount grows by this much each year, percent */
  grow: number;
  inflation: number;
  /** tax on gains in percent, taken once at the end, and the tax-free part of the gains */
  tax: number;
  free: number;
};
export type Year = { n: number; paid: number; value: number; real: number };
export type SaveResult = { rows: Year[]; paid: number; gross: number; tax: number; net: number; real: number; solved: number | null; error: "input" | "unreachable" | null };

function grow(s: Saving, months: number): Year[] {
  const q = (1 + s.rate / 100) ** (1 / 12);
  let value = s.start, paid = s.start, m = s.monthly;
  const rows: Year[] = [{ n: 0, paid, value, real: value }];
  for (let k = 1; k <= months; k++) {
    // Paid in at the start of the month.
    value = (value + m) * q;
    paid += m;
    if (k % 12 === 0) m *= 1 + s.grow / 100;
    if (k % 12 === 0 || k === months) rows.push({ n: k / 12, paid, value, real: value / (1 + s.inflation / 100) ** (k / 12) });
  }
  return rows;
}
function net(s: Saving, last: Year) {
  const tax = (Math.max(0, last.value - last.paid - s.free) * s.tax) / 100;
  return { tax, net: last.value - tax };
}
const endValue = (s: Saving, months = Math.round(s.years * 12)) => net(s, grow(s, months).at(-1)!).net;

export function saving(input: Saving): SaveResult {
  const s = { ...input };
  const bad: SaveResult = { rows: [], paid: 0, gross: 0, tax: 0, net: 0, real: 0, solved: null, error: "input" };
  if (![s.start, s.monthly, s.rate, s.years, s.goal, s.grow, s.inflation, s.tax, s.free].every(Number.isFinite)) return bad;
  if (s.start < 0 || s.monthly < 0 || s.rate <= -100 || s.rate > 100 || s.inflation <= -100 || s.grow <= -100) return bad;
  if (s.solve !== "years" && !(s.years > 0 && s.years <= 100)) return bad;
  let solved: number | null = null;
  if (s.solve !== "final") {
    if (!(s.goal > 0)) return bad;
    if (s.solve === "years") {
      let m = 1;
      while (m <= 1200 && endValue(s, m) < s.goal) m++;
      if (m > 1200) return { ...bad, error: "unreachable" };
      s.years = m / 12;
      solved = s.years;
    } else {
      const set = (x: number) => (s.solve === "monthly" ? { ...s, monthly: x } : { ...s, rate: x });
      let lo = 0, hi = s.solve === "monthly" ? s.goal : 100;
      if (endValue(set(hi)) < s.goal) return { ...bad, error: "unreachable" };
      if (endValue(set(lo)) >= s.goal) hi = 0;
      for (let k = 0; k < 80 && hi > lo; k++) { const mid = (lo + hi) / 2; if (endValue(set(mid)) < s.goal) lo = mid; else hi = mid; }
      // Round up, so the goal is really reached.
      solved = Math.max(0, Math.ceil(hi * 100 - 1e-6) / 100);
      Object.assign(s, set(solved));
    }
  }
  const rows = grow(s, Math.round(s.years * 12));
  const last = rows.at(-1)!;
  const n = net(s, last);
  return { rows, paid: last.paid, gross: last.value, tax: n.tax, net: n.net, real: n.net / (1 + s.inflation / 100) ** last.n, solved, error: null };
}

/** What a sum buys after some years, and what is needed to buy the same. */
export function inflation(amount: number, rate: number, years: number) {
  const f = (1 + rate / 100) ** years;
  return { worth: amount / f, needed: amount * f, loss: 1 - 1 / f, half: rate > 0 ? Math.log(2) / Math.log(1 + rate / 100) : null };
}

/* ---------- reading an offer ---------- */
/** Money in a text of unknown language: three digits after a separator are thousands. */
const money3 = (s: string) => {
  const t = s.replace(/['’\s]/g, "");
  return /^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/.test(t) ? +t.replace(/[.,]/g, "") : parseNum(t);
};
/** A rate or a number of years: a single separator is always the decimal sign, "3.875" stays 3.875. */
const small3 = (s: string) => (/^[^.,]*[.,][^.,]*$/.test(s) ? parseNum(s.replace(",", ".")) : parseNum(s));
/** A typed number. "250.000" is a quarter of a million in German, but a rate of "3.875" stays a rate. */
export const typed = (s: string, lang: string, small = false): number => (small ? small3(s) : parseNum(s, lang));

const N = "(\\d[\\d.,'’]*\\d|\\d)";
const RATE = /sollzins|zinssatz|nominalzins|zins(?!bindung)|interest|\brate\b|\bAPR\b/i;
const REPAY = /tilgung|repayment/i;
/** Which percentage belongs to which word, clause by clause: "3,8 % Zinsen, 2 % Tilgung" and "Zinsen 3,8 %, Tilgung 2 %" both work. */
function percents(t: string) {
  const out: { rate?: number; repay?: number; all: number[] } = { all: [] };
  for (const clause of t.split(/[;\n]|,(?!\d)|\.(?=\s|$)|\s(?:und|and|bei|with|mit)\s/i)) {
    const hits = [...clause.matchAll(new RegExp(`${N}\\s?(?:%|Prozent|percent)`, "gi"))];
    if (!hits.length) continue;
    const words = [...clause.matchAll(new RegExp(`${RATE.source}|${REPAY.source}`, "gi"))].map((w) => ({ at: w.index!, repay: REPAY.test(w[0]) }));
    const before = words.length > 0 && words[0].at < hits[0].index!;
    for (const h of hits) {
      const v = small3(h[1]), w = before ? words.filter((x) => x.at < h.index!).at(-1) : words.find((x) => x.at > h.index!);
      out.all.push(v);
      if (w?.repay) out.repay ??= v;
      else if (w) out.rate ??= v;
    }
  }
  out.rate ??= out.all.find((x) => x !== out.repay);
  return out;
}
/** "Darlehen 250.000 €, 3,8 % Zinsen, 2 % Tilgung, 10 Jahre Zinsbindung" → numbers for the form. */
export function readText(t: string): { mode: "loan"; value: Partial<Loan> } | { mode: "save"; value: Partial<Saving> } | null {
  const cur = "(?:€|EUR|Euro|\\$|USD|£|GBP|CHF)";
  const money = [...t.matchAll(new RegExp(`(?:${cur}\\s?${N}|${N}\\s?${cur})`, "gi"))].map((m) => ({ v: money3(m[1] ?? m[2]), at: m.index!, end: m.index! + m[0].length })).filter((m) => m.v > 0);
  const near = (re: RegExp) => { const m = re.exec(t); return m ? +m[1] : undefined; };
  const { rate, repay, all } = percents(t);
  const monthly = money.find((m) => /^\s*(?:\/\s?(?:Monat|mo)|pro Monat|im Monat|monatlich|mtl|a month|per month|monthly)/i.test(t.slice(m.end, m.end + 14)) || /(?:Rate|monatlich|monthly|instal?ment|payment)(?:\s+(?:von|of))?[\s:]*$/i.test(t.slice(Math.max(0, m.at - 24), m.at)));
  const rest = money.filter((m) => m !== monthly).sort((a, b) => b.v - a.v);
  // The sum named as the loan wins over a larger one, such as the total to be paid back.
  const amount = rest.find((m) => /(?:kredit|darlehen|loan|mortgage)(?:s?(?:summe|betrag)|\s+amount)?(?:\s+(?:von|über|of|for))?[\s:]*$/i.test(t.slice(Math.max(0, m.at - 34), m.at))) ?? rest[0];
  if (/kredit|darlehen|tilgung|finanzierung|baufi|\bloan|mortgage/i.test(t) && amount) {
    const fixed = near(/(\d{1,2})\s*(?:Jahre?|years?)?\s*(?:Zinsbindung|fest|fixed)/i) ?? near(/(?:Zinsbindung|fixed(?: for)?)[^\d]{0,12}(\d{1,2})(?!\d|[.,]\d)/i);
    const years = near(/(?:Laufzeit|term|over|über)[^\d]{0,12}(\d{1,2})\s*(?:Jahre|years)/i) ?? near(/(\d{1,2})\s*(?:Jahre|years)\s*(?:Laufzeit|term)/i);
    return { mode: "loan", value: { amount: amount.v, ...(rate != null ? { rate } : {}), ...(monthly ? { by: "payment" as const, payment: monthly.v } : repay != null ? { by: "repay" as const, repay } : years != null ? { by: "term" as const, years } : {}), ...(fixed != null ? { fixed } : {}) } };
  }
  if (/spar(en|plan|rate)|anleg|zinseszins|rendite|\bETF\b|\bsav(e|ing)|invest/i.test(t) && (amount || monthly)) {
    const years = near(/(\d{1,2})\s*(?:Jahren?|years)/i);
    return { mode: "save", value: { solve: "final", ...(monthly ? { monthly: monthly.v, start: amount?.v ?? 0 } : { start: amount!.v, monthly: 0 }), ...(all[0] != null ? { rate: all[0] } : {}), ...(years != null ? { years } : {}) } };
  }
  return null;
}
