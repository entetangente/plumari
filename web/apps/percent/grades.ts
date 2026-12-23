import { parseNum } from "@/lib/number";

/** Averages and conversions for German university grades (1.0 best, 4.0 just passed). */
export type Module = { id: string; name: string; grade: string; credits: string };

/** Drop everything after the given decimal place, without binary artefacts (2.3 stays 2.3). */
export const cut = (v: number, places = 1) => Math.trunc(Number((v * 10 ** places).toPrecision(12))) / 10 ** places;

/**
 * Average weighted by credits. Without any credits every grade counts the same. Modules without a
 * grade are still open. Anything outside 1 to 6 is left out and reported.
 */
export function average(modules: Module[], lang: string) {
  const weighted = modules.some((m) => parseNum(m.credits, lang) > 0);
  let sum = 0, weight = 0, open = 0;
  const wrong: string[] = [];
  for (const m of modules) {
    if (!m.name.trim() && !m.grade.trim() && !m.credits.trim()) continue;
    const w = weighted ? parseNum(m.credits || "0", lang) : 1;
    const g = parseNum(m.grade, lang);
    if (!(w >= 0) || (m.grade.trim() && !(g >= 1 && g <= 6))) wrong.push(m.id);
    else if (m.grade.trim()) {
      sum += g * w;
      weight += w;
    } else open += w;
  }
  return { avg: weight ? sum / weight : NaN, sum, weight, open, weighted, wrong };
}

/**
 * The average still needed in the open modules for a final grade of `target`. Only the first decimal
 * counts on the certificate, so 2.09 is still a 2.0 and the limit lies just below target + 0.1.
 */
export function needed(a: { sum: number; weight: number; open: number }, target: number) {
  if (!a.open || !(target >= 1 && target <= 4)) return null;
  const limit = (Math.round((target + 0.1) * 100) / 100) * (a.weight + a.open) - a.sum;
  const max = cut(limit / a.open - 1e-9, 2);
  return { max: Math.min(max, 4), state: max < 1 ? ("out" as const) : max >= 4 ? ("safe" as const) : ("open" as const) };
}

/** Modified Bavarian formula: 1 + 3 × (best − yours) ÷ (best − just passed). */
export function bavarian(best: number, pass: number, yours: number) {
  if (![best, pass, yours].every(Number.isFinite) || best === pass) return NaN;
  const share = (best - yours) / (best - pass);
  return share < 0 || share > 1 ? NaN : 1 + 3 * share;
}

/** Best grade and lowest pass, as commonly used. The certificate or the anabin database has the last word. */
export const SCALES = [
  { id: "ch", best: 6, pass: 4, en: "Switzerland", de: "Schweiz" },
  { id: "at", best: 1, pass: 4, en: "Austria", de: "Österreich" },
  { id: "fr", best: 20, pass: 10, en: "France", de: "Frankreich" },
  { id: "it", best: 30, pass: 18, en: "Italy", de: "Italien" },
  { id: "es", best: 10, pass: 5, en: "Spain", de: "Spanien" },
  { id: "nl", best: 10, pass: 6, en: "Netherlands", de: "Niederlande" },
  { id: "pl", best: 5, pass: 3, en: "Poland", de: "Polen" },
  { id: "us", best: 4, pass: 1, en: "USA (GPA)", de: "USA (GPA)" },
] as const;

export function gradeWord(g: number, lang: string) {
  const i = g <= 1.5 ? 0 : g <= 2.5 ? 1 : g <= 3.5 ? 2 : g <= 4 ? 3 : 4;
  return (lang === "de" ? ["sehr gut", "gut", "befriedigend", "ausreichend", "nicht bestanden"] : ["very good", "good", "satisfactory", "sufficient", "failed"])[i];
}
