/**
 * What a guide asks for. Every rule is optional: only what is set is checked. Numbers stay the text
 * people typed ("1,5", "10-12"), num() and range() read them.
 */
import { sanitizePlan, type Answer } from "./plan";

/** A rule in people's own words. No plan yet: nobody has read it so far. */
export type Free = { text: string; plan?: Answer; /** read by the language model, not by fixed patterns */ ai?: true; /** a sentence of the pasted guide */ guide?: true };
export type FontRule = { name: string; size: string };
export type Rules = {
  /** any one of these */
  fonts?: FontRule[];
  line?: string;
  align?: "justify" | "left";
  hyphen?: true;
  /** centimetres, empty for "not given"; `least` when more is fine too */
  margins?: { top: string; bottom: string; left: string; right: string; least: boolean };
  paper?: "a4" | "letter";
  pageNumbers?: "any" | "center" | "right";
  headings?: { h1: string; h2: string; h3: string };
  foot?: { size: string; line: string };
  quote?: { size: string; line: string };
  length?: { unit: "pages" | "words" | "chars"; min: string; max: string };
  toc?: true;
  /** headings that have to be there, separated by commas */
  parts?: string;
  quotes?: "de" | "en";
  spaces?: true;
  free?: Free[];
};
export type RuleId = Exclude<keyof Rules, "free">;
/** The order in which rules are shown. */
export const RULE_IDS: RuleId[] = ["fonts", "line", "align", "hyphen", "margins", "paper", "pageNumbers", "headings", "foot", "quote", "length", "toc", "parts", "quotes", "spaces"];

/** What most German universities ask for. */
export const usual = (lang: string): Rules =>
  lang === "de"
    ? { fonts: [{ name: "Times New Roman", size: "12" }, { name: "Arial", size: "11" }], line: "1,5", align: "justify", hyphen: true, margins: { top: "2,5", bottom: "2,5", left: "2,5", right: "2,5", least: false }, paper: "a4", pageNumbers: "any", foot: { size: "10", line: "1" }, toc: true }
    : { fonts: [{ name: "Times New Roman", size: "12" }], line: "2", align: "left", margins: { top: "2.54", bottom: "2.54", left: "2.54", right: "2.54", least: false }, pageNumbers: "any", foot: { size: "10", line: "1" }, toc: true };

/** What a rule starts with when it is added by hand. */
export const START: { [K in RuleId]-?: (lang: string) => NonNullable<Rules[K]> } = {
  fonts: () => [{ name: "Times New Roman", size: "12" }],
  line: (l) => (l === "de" ? "1,5" : "2"),
  align: () => "justify",
  hyphen: () => true,
  margins: (l) => usual(l).margins!,
  paper: (l) => (l === "de" ? "a4" : "letter"),
  pageNumbers: () => "any",
  headings: () => ({ h1: "14", h2: "12", h3: "12" }),
  foot: () => ({ size: "10", line: "1" }),
  quote: () => ({ size: "10", line: "1" }),
  length: () => ({ unit: "pages", min: "", max: "15" }),
  toc: () => true,
  parts: (l) => (l === "de" ? "Einleitung, Fazit, Literaturverzeichnis" : "Introduction, Conclusion, References"),
  quotes: (l) => (l === "de" ? "de" : "en"),
  spaces: () => true,
};

/** One number, with a comma or a point. Empty or unreadable text is null: that part is not asked for. */
export function num(s: string | undefined): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(?:pt|cm)?\.?\s*$/i.exec(s ?? "");
  const n = m ? Number(m[1].replace(",", ".")) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
}
/** Whole numbers with separators for thousands: "25.000", "25,000", "25 000". */
export function count(s: string): number | null {
  const t = s.replace(/[.,\s\u202f](?=\d{3}(?!\d))/g, "").trim();
  return /^\d+$/.test(t) && Number(t) > 0 ? Number(t) : null;
}
/** "12", "10-12" or "11+" (that or more) */
export function range(s: string | undefined): [number, number] | null {
  const up = /^(.*\d)\s*\+\s*$/.exec(s ?? "");
  if (up) { const n = num(up[1]); return n === null ? null : [n, Infinity]; }
  const [a, b, more] = (s ?? "").split(/[-–]/);
  const lo = num(a), hi = b === undefined ? lo : num(b);
  return lo === null || hi === null || more !== undefined ? null : lo <= hi ? [lo, hi] : [hi, lo];
}

/** More than any guide has, but a pasted book must not keep the computer busy for hours. */
export const FREE_MAX = 60;

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const str = (x: unknown, max = 80) => (typeof x === "string" ? x.slice(0, max) : "");

/** Rules from links, backups and saved sets are not trusted. */
export function sanitize(x: unknown): Rules {
  if (!isObj(x)) return {};
  const r: Rules = {};
  const pick = <T extends string>(v: unknown, all: readonly T[]) => (all.includes(v as T) ? (v as T) : undefined);
  const texts = <K extends string>(v: unknown, keys: readonly K[]) => (isObj(v) ? (Object.fromEntries(keys.map((k) => [k, str(v[k])])) as Record<K, string>) : undefined);
  if (Array.isArray(x.fonts)) {
    const f = x.fonts.filter(isObj).slice(0, 6).map((o) => ({ name: str(o.name), size: str(o.size, 12) }));
    if (f.length) r.fonts = f;
  }
  if (typeof x.line === "string") r.line = str(x.line, 12);
  if (typeof x.parts === "string") r.parts = str(x.parts, 600);
  for (const k of ["hyphen", "toc", "spaces"] as const) if (x[k] === true) r[k] = true;
  const set = <K extends RuleId>(k: K, v: Rules[K] | undefined) => v !== undefined && (r[k] = v);
  set("align", pick(x.align, ["justify", "left"]));
  set("paper", pick(x.paper, ["a4", "letter"]));
  set("pageNumbers", pick(x.pageNumbers, ["any", "center", "right"]));
  set("quotes", pick(x.quotes, ["de", "en"]));
  const m = texts(x.margins, ["top", "bottom", "left", "right"]);
  if (m) r.margins = { ...m, least: (x.margins as { least?: unknown }).least === true };
  set("headings", texts(x.headings, ["h1", "h2", "h3"]));
  set("foot", texts(x.foot, ["size", "line"]));
  set("quote", texts(x.quote, ["size", "line"]));
  const l = texts(x.length, ["min", "max"]);
  if (l) r.length = { ...l, unit: pick((x.length as { unit?: unknown }).unit, ["pages", "words", "chars"]) ?? "pages" };
  if (Array.isArray(x.free)) {
    const free = x.free.filter(isObj).slice(0, FREE_MAX).filter((o) => str(o.text, 300).trim()).map((o): Free => {
      const plan = o.plan === "other" ? "other" : sanitizePlan(o.plan) ?? undefined;
      return { text: str(o.text, 300).trim(), ...(plan && { plan }), ...(plan && o.ai === true && { ai: true }), ...(o.guide === true && { guide: true }) };
    });
    if (free.length) r.free = free;
  }
  return r;
}

/** Parts of a paper and the names they go by. */
export const PARTS: { de: string; en: string; is: RegExp }[] = [
  { de: "Abstract", en: "Abstract", is: /^(abstract|kurzfassung|summary)\b/i },
  { de: "Einleitung", en: "Introduction", is: /^(einleitung|einführung|introduction)\b/i },
  { de: "Fazit", en: "Conclusion", is: /^(fazit|schluss|resümee|zusammenfassung|conclusions?|(?:.* )?ausblick)\b/i },
  { de: "Literaturverzeichnis", en: "References", is: /^(literatur(?:verzeichnis|angaben)?|quellen(?:verzeichnis)?|quellen- und literaturverzeichnis|literatur- und quellenverzeichnis|bibliogra(?:ph|f)(?:y|ie)|references|works cited|reference list)\b/i },
  { de: "Abbildungsverzeichnis", en: "List of Figures", is: /^(abbildungsverzeichnis|list of figures)\b/i },
  { de: "Tabellenverzeichnis", en: "List of Tables", is: /^(tabellenverzeichnis|list of tables)\b/i },
  { de: "Abkürzungsverzeichnis", en: "Abbreviations", is: /^(abkürzungsverzeichnis|(?:list of )?abbreviations)\b/i },
  { de: "Eigenständigkeitserklärung", en: "Declaration of Authorship", is: /(eigenständigkeitserklärung|selbst(?:st)?ändigkeitserklärung|plagiatserklärung|eidesstattliche|ehrenwörtliche|declaration of (?:authorship|originality))/i },
];
const bare = (t: string) => t.replace(/^\s*(?:(?:\d+|[ivxlc]+|[a-z])(?:[.)]\d*)*[.)]?\s+)/i, "").trim();
/** Does this heading stand for the wanted part? "5. Fazit und Ausblick" does for "Schluss". */
export function isPart(heading: string, want: string): boolean {
  const h = bare(heading), w = want.trim();
  const p = PARTS.find((x) => x.is.test(w));
  return p ? p.is.test(h) || p.is.test(heading.trim()) : h.toLowerCase().includes(w.toLowerCase());
}
export const isReferences = (heading: string) => isPart(heading, "Literaturverzeichnis");
