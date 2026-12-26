import { ownWords } from "./academic";
import type { Lang } from "./academic-words";
import type { OwnRule } from "./own-rules";
import { FILLER, SHORTER, TERMS } from "./shorten-words";
import { sentences, textLanguage, WORD } from "./text";

/** "Kürzen": what can be said in fewer words, and the word of the subject for a description. Lists on this device. */
export type Part = "short" | "term" | "split";
/**
 * `put` goes into the text as it is. Without it the sentence has to be rebuilt by hand: `tip` is the word
 * to build it with, "!" for a lead-in that can go, or for a long sentence its number of words.
 */
export type Idea = { from: number; to: number; part: Part; put?: string; tip?: string; saves: number; /** only leaves something out */ cut?: true; /** the first words of a long sentence */ start?: string };
export const LONG = 30;

type Rule = { re: RegExp; to: string; tip: boolean };
const EDGE = "[\\p{L}\\p{N}\\p{M}_-]";
const cache = new Map<string, Rule[]>();
function rules(key: string, list: string): Rule[] {
  const old = cache.get(key);
  if (old) return old;
  const made = list.trim().split("\n").map((line) => {
    const i = line.lastIndexOf(" => ");
    const to = line.slice(i + 4).trim();
    // A space in a pattern is also a line break, but not an empty line.
    const re = new RegExp(`(?<!${EDGE})(?:${line.slice(0, i).replaceAll(" ", "(?:[^\\S\\n]{1,4}|[^\\S\\n]?\\n[^\\S\\n]?)")})(?!${EDGE})`, "giu");
    return { re, to: to.replace(/^\? /, ""), tip: to.startsWith("? ") };
  });
  cache.set(key, made);
  return made;
}
const count = (s: string) => s.match(WORD)?.length ?? 0;
const upper = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
const VOWEL = /^[aeiou]/i;

export function shorten(input: string, ui: Lang, own: OwnRule[] = []) {
  const text = input.normalize("NFC");
  const lang = textLanguage(text, ui);
  const prose = ownWords(text);
  const ideas: Idea[] = [];
  /** Is this the first word of a sentence? */
  const first = (at: number) => /(?:^|[.!?:…]["”“»)\]]*\s+|\n\s*(?:[-*+#]+\s+|\d+[.)]\s+)?)$/.test(prose.slice(Math.max(0, at - 12), at)) || !prose.slice(Math.max(0, at - 12), at).trim();
  const put = (from: number, to: number, part: Part, word: string) => {
    const old = text.slice(from, to);
    if (word === "-") {
      // The space goes with it, and a new first word gets a capital.
      const next = /^,?\s+(\S)?/.exec(text.slice(to));
      if (!next) return;
      const cap = first(from) && next[1] ? next[1].toUpperCase() : "";
      return ideas.push({ from, to: to + next[0].length - (cap || !next[1] ? 0 : 1), part, put: cap, cut: true, saves: count(old) });
    }
    const now = /^\p{Lu}/u.test(old) && first(from) ? upper(word) : word;
    // "an average value" and "a mean"
    const article = lang === "en" && /(?<!\p{L})an?\s+$/iu.test(text.slice(Math.max(0, from - 4), from)) && VOWEL.test(old) !== VOWEL.test(word);
    ideas.push({ from, to, part, ...(article ? { tip: word } : { put: now }), saves: count(old) - count(word) });
  };
  for (const part of ["short", "term"] as const) for (const r of rules(`${part}-${lang}`, (part === "short" ? SHORTER : TERMS)[lang])) for (const m of prose.matchAll(r.re)) {
    const from = m.index, to = from + m[0].length;
    if (r.tip) { ideas.push({ from, to, part, tip: r.to, saves: 0 }); continue; }
    const end = m.slice(1).find((x) => x !== undefined) ?? "";
    const word = r.to.replace("$1", end);
    if (word !== m[0]) put(from, to, part, word);
  }

  // Fillers: not at the start of a clause, where they hold a place, and not after "nicht", where they say something.
  for (const m of prose.matchAll(new RegExp(`(?<=[\\p{L}\\p{N})] )(?<!(?<!\\p{L})(?:und|oder|aber|denn|sondern|doch|nicht|and|or|but|not|n['’]t) )(?:${FILLER[lang]})(?= [\\p{L}\\p{N}])(?!${EDGE})`, "gu"))) put(m.index, m.index + m[0].length, "short", "-");
  // The same word twice, except where grammar can ask for it ("had had") and in names ("Mau Mau").
  for (const m of prose.matchAll(/(?<![\p{L}\p{N}-])(\p{Ll}{2,}) \1(?![\p{L}\p{N}-])/gu)) if (!/^(?:die|der|das|den|dem|sie|dass|that|had|is)$/i.test(m[1])) put(m.index, m.index + m[0].length, "short", m[1]);

  // "Statt … … schreiben" from the own rules. With another ending the new word needs one too.
  for (const r of own) if (r.t === "avoid" && r.use) {
    const esc = r.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    for (const m of prose.matchAll(new RegExp(`(?<!${EDGE})${esc}(e[nmrs]?|n|s)?(?!${EDGE})`, r.word.length < 2 ? "gu" : "giu"))) {
      if (m[1]) ideas.push({ from: m.index, to: m.index + m[0].length, part: "term", tip: r.use, saves: 0 });
      else put(m.index, m.index + m[0].length, "term", r.use);
    }
  }

  // The word people chose themselves first, then the longer find.
  ideas.reverse();
  ideas.sort((a, b) => a.from - b.from || b.to - a.to);
  const out: Idea[] = [];
  for (const h of ideas) if (h.from >= (out.at(-1)?.to ?? 0)) out.push(h);

  let at = 0;
  const free = (from: number, to: number) => !out.some((h) => h.from < to && from < h.to);
  const long: Idea[] = [];
  for (const s of sentences(prose)) {
    const from = prose.indexOf(s, at);
    if (from < 0) continue;
    at = from + s.length;
    const n = count(s);
    // Lines of a table and lists without full stops are no sentences.
    if (n <= LONG || s.includes("|") || s.split("\n").length > 6) continue;
    const cut = [...s.matchAll(/;(?= )|,(?= (?:und|aber|denn|doch|wobei|während|sodass|wodurch|weshalb|and|but|which|whereas|while|so) )/g)]
      .map((m) => ({ i: m.index, off: Math.abs(m.index - s.length / 2) })).filter((x) => x.off < s.length * 0.35).sort((a, b) => a.off - b.off);
    const spots = cut.map(({ i }) => ({ from: from + i, to: from + i + (/^\S\s+\S+/.exec(s.slice(i))?.[0].length ?? 1) }));
    const start = { from, to: from + (/^\S+/.exec(s)?.[0].length ?? 1) };
    const spot = [...spots, start].find((x) => free(x.from, x.to));
    if (spot) long.push({ ...spot, part: "split", tip: String(n), start: `${text.slice(from, at).split(/\s+/).slice(0, 6).join(" ")} …`, saves: 0 });
  }
  const all = [...out, ...long].sort((a, b) => a.from - b.from);
  const words = count(text);
  return { text, lang, words, ideas: all, saves: all.reduce((n, h) => n + (h.part === "short" && h.put !== undefined ? h.saves : 0), 0) };
}

export function apply(text: string, ideas: Idea[]) {
  let out = "", at = 0;
  for (const h of [...ideas].sort((a, b) => a.from - b.from)) {
    if (h.put === undefined || h.from < at) continue;
    out += text.slice(at, h.from) + h.put;
    at = h.to;
  }
  return out + text.slice(at);
}
