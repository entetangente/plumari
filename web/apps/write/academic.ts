import { sentences, textLanguage, WORD } from "./text";
import { ACADEMIC, CASUAL, CLAIM, EVERYDAY, KNOWN_SHORT, PERSON, TERM_ENDING, VAGUE, type Lang } from "./academic-words";

/** Academic style check: rules and word lists on this device. It gives hints, it cannot understand a text. */
export type Kind = "casual" | "vague" | "claim" | "short" | "person" | "term";
/** `why` is a reason (see academic-words.ts), `use` words to write instead, in the language of the text. */
export type Hit = { from: number; to: number; kind: Kind; why?: Reason; use?: string };
export type Reason = "-" | "#" | "?" | "~" | "@" | "_" | "!";
export type Verdict = "short" | "academic" | "mixed" | "plain" | "casual";

type Rule = { re: RegExp; why?: Reason; use?: string };
const EDGE = "[\\p{L}\\p{N}\\p{M}_-]";
const whole = (p: string, flags: string) => new RegExp(`(?<!${EDGE})(?:${p})(?!${EDGE})`, flags);

function rules(list: string): Rule[] {
  return list.trim().split("\n").flatMap((line) => {
    const [pattern, to = ""] = line.split("=>").map((x) => x.trim());
    const hint: Omit<Rule, "re"> = /^[-#?~@_]$/.test(to) ? { why: to as Reason } : { use: to || undefined };
    // "a|= b" mixes both: from "= " on, the case counts.
    const [any, exact] = pattern.startsWith("= ") ? ["", pattern.slice(2)] : pattern.split("|= ");
    return [any && { re: whole(any, "giu"), ...hint }, exact && { re: whole(exact.replaceAll("|= ", "|"), "gu"), ...hint }].filter((x): x is Rule => !!x);
  });
}
const cache = new Map<string, Rule[]>();
const cached = (key: string, list: string) => cache.get(key) ?? cache.set(key, rules(list)).get(key)!;

/** Everything that is not the author's own prose becomes spaces, so positions stay the same. */
export function ownWords(text: string, formulas = false) {
  const blank = (s: string) => s.replace(/[^\n]/g, " ");
  const refs = /^[#\s\d.]*(?:Literaturverzeichnis|Literatur|Quellenverzeichnis|Quellen|References|Bibliography|Works cited)[:*\s]*$/gim;
  let end = text.length;
  // The last such heading, and only near the end: "Literatur" can also be a chapter.
  for (const m of text.matchAll(refs)) if (m.index > text.length * 0.4) end = m.index;
  return text.slice(0, end)
    .replace(/```[\s\S]*?(?:```|$)|`[^`\n]+`/g, blank)
    .replace(/\$\$[\s\S]+?\$\$|\$[^$\n]+\$/g, formulas ? (m) => m : blank)
    .replace(/^>.*$/gm, blank)
    .replace(/„[^“”"\n]{1,1500}[“”"]|“[^”\n]{1,1500}”|»[^«\n]{1,1500}«|«[^»\n]{1,1500}»|"[^"\n]{1,1500}"/g, blank)
    .replace(/https?:\/\/\S+|www\.\S+|\S+@\S+\.\w+/g, blank) + blank(text.slice(end));
}

/** (Müller 2020), Müller (2020), [3], [@key], vgl., a footnote mark */
export const CITED = /\([^()\n]*\b(?:1[5-9]|20)\d\d[a-z]?\b[^()\n]*\)|\[(?:\d|@|\^)|\\(?:cite|footnote|parencite|autocite)|\bvgl\.|\bebd\b|\bibid\b|\bet al\b|[¹²³⁴-⁹]/i;

/** The word without its inflection, as far as the lists need it. */
function* forms(w: string, lang: Lang) {
  yield w;
  const ends = lang === "de" ? ["e", "n", "s", "en", "er", "es", "em", "t", "te", "ten"] : ["s", "es", "ed", "d", "ly"];
  for (const e of ends) if (w.length - e.length > 3 && w.endsWith(e)) {
    const stem = w.slice(0, -e.length);
    yield stem;
    if (lang === "de") yield `${stem}en`;
  }
}

export function isTerm(word: string, lang: Lang) {
  const w = word.toLowerCase();
  if (w.length < 5) return false;
  const all = [...forms(w, lang)];
  if (all.some((x) => ACADEMIC[lang].has(x))) return true;
  if (all.some((x) => EVERYDAY[lang].has(x))) return false;
  // "Fachwort-Variante": the last part decides, as in German compounds.
  const last = w.split("-").at(-1)!;
  if (last !== w) return isTerm(last, lang);
  if (w.length < 7 || !all.some((x) => TERM_ENDING[lang].test(x))) return false;
  // "Verkehrssituation" is no more special than "Situation".
  return lang !== "de" || ![...EVERYDAY.de].some((x) => x.length > 5 && all.some((y) => y.endsWith(x)));
}

const ROMAN = /^[IVXLCDM]+$/;

export function check(input: string, ui: Lang) {
  // Letters with separate accents (text from a Mac) would hide from the word lists.
  const text = input.normalize("NFC");
  const lang = textLanguage(text, ui);
  const own = ownWords(text);
  const hits: Hit[] = [];
  const add = (kind: Kind, list: string) => {
    for (const r of cached(`${kind}-${lang}`, list)) for (const m of own.matchAll(r.re)) {
      if (m[0].trim()) hits.push({ from: m.index, to: m.index + m[0].length, kind, why: r.why, use: r.use });
    }
  };

  add("casual", CASUAL[lang]);
  // Not after a number or a single letter: 5! and n! are maths.
  for (const m of own.matchAll(/(?<=(?:\p{L}{2}|[)\s]))!+(?!=)/gu)) hits.push({ from: m.index, to: m.index + m[0].length, kind: "casual", why: "!" });
  add("vague", VAGUE[lang]);
  add("person", PERSON[lang]);

  let at = 0;
  for (const s of sentences(own)) {
    const from = own.indexOf(s, at);
    if (from < 0) continue;
    at = from + s.length;
    // A footnote mark or bracket right after the full stop still belongs to the sentence.
    if (CITED.test(text.slice(from, at)) || /^\s?(?:\[\d|\[\^|[¹²³⁴-⁹])/.test(text.slice(at, at + 4))) continue;
    for (const r of cached(`claim-${lang}`, CLAIM[lang])) for (const m of s.matchAll(r.re)) hits.push({ from: from + m.index, to: from + m.index + m[0].length, kind: "claim" });
  }

  const seen = new Set<string>();
  for (const m of own.matchAll(whole("\\p{Lu}{2,6}", "gu"))) {
    const w = m[0];
    if (seen.has(w)) continue;
    seen.add(w);
    if (KNOWN_SHORT.has(w) || ROMAN.test(w)) continue;
    const line = own.slice(own.lastIndexOf("\n", m.index) + 1, (own.indexOf("\n", m.index) + 1 || own.length + 1) - 1);
    if (line === line.toUpperCase()) continue; // a heading in capitals
    const explained = new RegExp(`\\(\\s*(?:kurz:?\\s|im Folgenden:?\\s|abgekürzt\\s|hereafter\\s)?${w}s?\\b|\\b${w}s?\\s*(?:\\(|=|steht für|stands for)`, "u");
    if (!explained.test(text)) hits.push({ from: m.index, to: m.index + w.length, kind: "short" });
  }

  const words = [...own.matchAll(WORD)];
  for (const m of words) if (isTerm(m[0], lang)) hits.push({ from: m.index, to: m.index + m[0].length, kind: "term" });

  // One mark per place. At the same place the longer hit says more, and a problem comes before a term.
  const ORDER: Kind[] = ["casual", "claim", "vague", "short", "person", "term"];
  hits.sort((a, b) => a.from - b.from || b.to - a.to || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  const marks: Hit[] = [];
  for (const h of hits) if (h.from >= (marks.at(-1)?.to ?? 0)) marks.push(h);

  const n = (k: Kind) => marks.filter((h) => h.kind === k).length;
  const per100 = (x: number) => (words.length ? (x / words.length) * 100 : 0);
  const terms = per100(n("term"));
  const casual = per100(n("casual"));
  return { text, lang, words: words.length, marks, terms, casual, verdict: verdict(words.length, terms, casual, lang) };
}

/**
 * Limits set with real texts: German Wikipedia articles on scientific subjects have 4 to 6 terms per
 * 100 words, their talk pages 0 to 2. In the Brown corpus research papers have about 2.6, news and
 * novels under 1. English terms are counted lower because the lists know fewer of them.
 */
export function verdict(words: number, terms: number, casual: number, lang: Lang): Verdict {
  if (words < 50) return "short";
  const special = terms >= (lang === "de" ? 3.5 : 2.2);
  if (casual >= 1) return special ? "mixed" : "casual";
  return special ? (casual >= 0.4 ? "mixed" : "academic") : "plain";
}

/** The same word several times is one line in the list. */
export function group(text: string, marks: Hit[], kind: Kind) {
  const out = new Map<string, { word: string; at: number[]; why?: Reason; use?: string }>();
  for (const h of marks) if (h.kind === kind) {
    const word = text.slice(h.from, h.to).replace(/\s+/g, " ");
    const key = word.toLowerCase();
    const g = out.get(key) ?? out.set(key, { word, at: [], why: h.why, use: h.use }).get(key)!;
    g.at.push(h.from);
  }
  return [...out.values()].sort((a, b) => b.at.length - a.at.length);
}
