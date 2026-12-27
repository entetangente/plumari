import { ownWords } from "./academic";
import type { Lang } from "./academic-words";
import type { OwnRule } from "./own-rules";
import { FILLER, MAYBE, MAYBE_ADJECTIVE, SHORTER, TERMS } from "./shorten-words";
import { sentences, textLanguage, WORD } from "./text";

/** "Kürzen": what can be said in fewer words, and the word of the subject for a description. Lists on this device. */
export type Part = "short" | "term" | "maybe" | "split";
/**
 * `put` goes into the text as it is. Without it the sentence has to be rebuilt by hand: `tip` is the word
 * to build it with, "!" for a lead-in that can go, "!…" what to do, or for a long sentence its number of words.
 */
export type Idea = { from: number; to: number; part: Part; put?: string; tip?: string; saves: number; /** only leaves something out; for a long sentence: it can be split here */ cut?: true; /** what the list calls it, where that is not the marked text */ name?: string };
export const LONG = 25;
/** With no long sentence the longest ones are shown, from this length on: that is where cutting pays. */
const LONGEST = 14;

type Rule = { re: RegExp; to: string; tip: boolean };
const EDGE = "[\\p{L}\\p{N}\\p{M}_-]";
const cache = new Map<string, Rule[]>();
export function rules(key: string, list: string): Rule[] {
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

/** Puts a word in place of another one, or leaves it out, so that the sentence around it stays right. */
export function writer(text: string, prose: string, lang: Lang) {
  /** Is this the first word of a sentence? */
  const first = (at: number) => /(?:^|[.!?:…]["”“»)\]]*\s+|\n\s*(?:[-*+#]+\s+|\d+[.)]\s+)?)$/.test(prose.slice(Math.max(0, at - 12), at)) || !prose.slice(Math.max(0, at - 12), at).trim();
  const write = (from: number, to: number, word: string): Pick<Idea, "put" | "cut" | "tip" | "name"> & { to: number } | null => {
    const old = text.slice(from, to);
    if (word === "-") {
      // The space goes with it, and a new first word gets a capital.
      const next = /^,?\s+(\S)?/.exec(text.slice(to));
      if (!next) return null;
      const cap = first(from) && /\p{Ll}/u.test(next[1] ?? "") ? next[1].toUpperCase() : "";
      return { to: to + next[0].length - (cap || !next[1] ? 0 : 1), put: cap, cut: true, name: old };
    }
    const now = /^\p{Lu}/u.test(old) && first(from) ? upper(word) : word;
    // "an average value" and "a mean"
    const article = lang === "en" && /(?<!\p{L})an?\s+$/iu.test(text.slice(Math.max(0, from - 4), from)) && VOWEL.test(old) !== VOWEL.test(word);
    return { to, ...(article ? { tip: word } : { put: now }) };
  };
  return { first, write };
}

export function shorten(input: string, ui: Lang, own: OwnRule[] = []) {
  const text = input.normalize("NFC");
  const lang = textLanguage(text, ui);
  const prose = ownWords(text);
  const ideas: Idea[] = [];
  const { write } = writer(text, prose, lang);
  const put = (from: number, to: number, part: Part, word: string) => {
    const x = write(from, to, word);
    if (x) ideas.push({ from, part, ...x, saves: count(text.slice(from, to)) - (word === "-" ? 0 : count(word)) });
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
  // Words that are often empty. The person decides one by one.
  const inside = (words: string, before: string) => new RegExp(`(?<=${before})(?:${words})(?= [\\p{L}\\p{N}])(?!${EDGE})`, "gu");
  const clause = lang === "de" ? "und|oder|aber|denn|sondern|doch|nicht|so|zu|wie" : "and|or|but|not|n['’]t|so|too|how|as|the|a|an";
  for (const m of prose.matchAll(inside(MAYBE[lang], `[\\p{L}\\p{N})] (?<!(?<!\\p{L})(?:${clause}) )`))) put(m.index, m.index + m[0].length, "maybe", "-");
  for (const m of prose.matchAll(inside(MAYBE_ADJECTIVE[lang], lang === "de" ? "(?<!\\p{L})(?:[Dd]ie|[Dd]er|[Dd]en|[Dd]em|[Dd]as|[Dd]es) " : "(?<!\\p{L})[Tt]he "))) put(m.index, m.index + m[0].length, "maybe", "-");
  // A remark in brackets, unless it is a reference, a number or an abbreviation.
  for (const m of prose.matchAll(/ \((?=[^()\n]*\p{Ll}{3})(?![^()\n]*\d)(?!(?:vgl|siehe|s\.|Abb|Tab|see|cf|Fig))[^()\n]{12,200}\)/gu)) ideas.push({ from: m.index, to: m.index + m[0].length, part: "maybe", put: "", cut: true, saves: count(m[0]) });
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
  // A single word that may go never hides the wording around it.
  const sure = ideas.filter((x) => x.part !== "maybe");
  ideas.splice(0, ideas.length, ...sure, ...ideas.filter((x) => x.part === "maybe" && !sure.some((h) => h.from < x.to && x.from < h.to)));
  ideas.sort((a, b) => a.from - b.from || b.to - a.to);
  const out: Idea[] = [];
  for (const h of ideas) if (h.from >= (out.at(-1)?.to ?? 0)) out.push(h);

  let at = 0;
  const free = (from: number, to: number) => !out.some((h) => h.from < to && from < h.to);
  const found: { s: string; from: number; n: number }[] = [];
  for (const s of sentences(prose)) {
    const from = prose.indexOf(s, at);
    if (from < 0) continue;
    at = from + s.length;
    // Lines of a table and lists without full stops are no sentences.
    if (!s.includes("|") && s.split("\n").length <= 6) found.push({ s, from, n: count(s) });
  }
  let far = found.filter((x) => x.n > LONG);
  if (!far.length) far = found.filter((x) => x.n >= LONGEST).sort((a, b) => b.n - a.n).slice(0, 3);
  const long: Idea[] = [];
  for (const { s, from, n } of far) {
    const cut = [...s.matchAll(/;(?= )|,(?= (?:und|aber|denn|doch|wobei|während|sodass|wodurch|weshalb|and|but|which|whereas|while|so) )/g)]
      .map((m) => ({ i: m.index, off: Math.abs(m.index - s.length / 2) })).filter((x) => x.off < s.length * 0.35).sort((a, b) => a.off - b.off);
    const spots = cut.map(({ i }) => ({ from: from + i, to: from + i + (/^\S\s+\S+/.exec(s.slice(i))?.[0].length ?? 1) }));
    // Otherwise the first word that has no mark yet.
    const words = [...s.matchAll(/\S*\p{L}\S*/gu)].map((m) => ({ from: from + m.index, to: from + m.index + m[0].length }));
    const spot = [...spots, ...words].find((x) => free(x.from, x.to));
    if (spot) long.push({ ...spot, part: "split", ...(spots.includes(spot) && { cut: true as const }), tip: String(n), name: `${text.slice(from, from + s.length).split(/\s+/).slice(0, 6).join(" ")} …`, saves: 0 });
  }
  const all = [...out, ...long].sort((a, b) => a.from - b.from);
  const words = count(text);
  const sum = (part: Part) => all.reduce((n, h) => n + (h.part === part && h.put !== undefined ? h.saves : 0), 0);
  return { text, lang, words, ideas: all, maybe: sum("maybe"), saves: sum("short") };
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
