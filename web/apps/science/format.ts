import { useState } from "react";
import { parseNum } from "@/lib/number";
import { read, work } from "./expr";
import { raised } from "./units";

const loc = (lang: string) => (lang === "de" ? "de-DE" : "en-GB");
/** "0,00012", "1,5 · 10⁻⁶": as many digits as say something. */
export function show(v: number, lang: string, digits = 6): string {
  if (!Number.isFinite(v)) return "–";
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e7 || a < 1e-4)) {
    const [m, e] = v.toExponential(digits - 1).split("e");
    return `${Number(m).toLocaleString(loc(lang), { maximumSignificantDigits: digits })} · 10${raised(+e)}`;
  }
  return v.toLocaleString(loc(lang), { maximumSignificantDigits: digits });
}
/** The same for a field or a spreadsheet: no grouping, "1,5e-6". */
export function plain(v: number, lang: string, digits = 12): string {
  if (!Number.isFinite(v)) return "";
  const n = Number(v.toPrecision(digits));
  const s = String(n).replace("e+", "e");
  // Three digits after a point would be read as thousands in the other language, and the comma does not have that trouble.
  return lang === "de" ? s.replace(".", ",") : s;
}
/** A number as typed into a field; small sums such as 2*3,5 or 6,6*10^-34 count as well. */
export function typed(text: string, lang: string): number {
  if (!text.trim()) return NaN;
  const v = parseNum(text, lang);
  if (!Number.isNaN(v)) return v;
  try {
    return work(read(text, { lang, letters: "symbols" }).node);
  } catch {
    return NaN;
  }
}

/** Inputs stay while plumari is open and are gone afterwards: nothing a person types here is stored. */
const kept = new Map<string, unknown>();
export function useKept<T>(key: string, start: T): [T, (v: T | ((o: T) => T)) => void] {
  const [v, set] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : start));
  return [v, (next) => set((o) => { const n = typeof next === "function" ? (next as (o: T) => T)(o) : next; kept.set(key, n); return n; })];
}
