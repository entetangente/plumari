import { cents, parseNum } from "@/lib/number";
import { parseCsv } from "@/lib/csv";

/** The arithmetic of plumari prozente & preise, free of UI so every rule can be tested. */
export type PKind = "of" | "is" | "change" | "plus" | "minus";
export type Item = { id: string; label: string; amount: string; rate: string };

export const percent = (kind: PKind, x: number, y: number) =>
  ({ of: (x / 100) * y, is: (x / y) * 100, change: ((y - x) / Math.abs(x)) * 100, plus: y * (1 + x / 100), minus: y * (1 - x / 100) })[kind];

/**
 * VAT the way invoices do it: amounts are added up per rate and the tax is rounded once per rate.
 * Net, tax and gross therefore always add up to the cent.
 */
export function vat(items: Item[], kind: "net" | "gross", lang: string) {
  const rows = items.map((it) => {
    const a = cents(parseNum(it.amount, lang));
    const pct = parseNum(it.rate, lang);
    const tax = kind === "net" ? cents((a * pct) / 100) : cents(a - a / (1 + pct / 100));
    return { ...it, pct, net: kind === "net" ? a : cents(a - tax), tax, gross: kind === "net" ? cents(a + tax) : a };
  });
  const valid = rows.filter((r) => Number.isFinite(r.net) && Number.isFinite(r.tax));
  const sums = new Map<number, number>();
  for (const r of valid) sums.set(r.pct, cents((sums.get(r.pct) ?? 0) + (kind === "net" ? r.net : r.gross)));
  const rates = [...sums]
    .sort((a, b) => b[0] - a[0])
    .map(([pct, sum]) => {
      const tax = kind === "net" ? cents((sum * pct) / 100) : cents(sum - sum / (1 + pct / 100));
      return { pct, tax, net: kind === "net" ? sum : cents(sum - tax), gross: kind === "net" ? cents(sum + tax) : sum };
    });
  const total = (k: "net" | "tax" | "gross") => cents(rates.reduce((n, r) => n + r[k], 0));
  return { rows, valid, rates, net: total("net"), tax: total("tax"), gross: total("gross") };
}

/** Discounts one after another, then a fixed amount off. Never below zero. */
export function discount(price: number, steps: number[], off: number) {
  const cuts: number[] = [];
  let left = price;
  for (const p of steps) {
    const cut = Number.isFinite(p) ? (left * p) / 100 : 0;
    cuts.push(cut);
    left -= cut;
  }
  const final = cents(Math.max(0, left - (Number.isFinite(off) ? off : 0)));
  return { cuts, final, saved: cents(price - final), effective: price > 0 ? (1 - final / price) * 100 : NaN };
}

export function margin(by: "price" | "margin" | "markup", cost: number, price: number, pct: number) {
  // A margin of 100 % or more has no price that reaches it.
  const sell = by === "price" ? price : by === "margin" ? (pct < 100 ? cost / (1 - pct / 100) : NaN) : cost * (1 + pct / 100);
  const profit = sell - cost;
  return { sell, profit, margin: sell > 0 ? (profit / sell) * 100 : NaN, markup: cost > 0 ? (profit / cost) * 100 : NaN };
}

/** Rows of a CSV as invoice items: finds the amount and rate columns by name, else by position. */
export function itemsFromCsv(text: string, lang: string): Omit<Item, "id">[] {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const find = (re: RegExp) => rows[0].findIndex((h) => re.test(h.trim()));
  const hasHead = !rows[0].slice(1).some((c) => Number.isFinite(parseNum(c, lang)));
  let a = hasHead ? find(/betrag|preis|summe|netto|amount|price|total|net/i) : -1;
  if (a < 0) a = (rows[1] ?? rows[0]).findIndex((c, i) => i > 0 && Number.isFinite(parseNum(c, lang)));
  if (a < 0) return [];
  const r = hasHead ? find(/satz|mwst|ust|steuer|rate|vat|tax/i) : a + 1;
  const l = hasHead ? Math.max(0, find(/position|artikel|bezeichnung|name|item|label|description|titel/i)) : 0;
  return rows
    .slice(hasHead ? 1 : 0)
    .filter((c) => Number.isFinite(parseNum(c[a] ?? "", lang)))
    .map((c) => ({ label: l === a ? "" : (c[l] ?? ""), amount: c[a].trim(), rate: Number.isFinite(parseNum(c[r] ?? "", lang)) ? c[r].trim() : "19" }));
}
