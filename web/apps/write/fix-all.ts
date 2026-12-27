import { check, ownWords } from "./academic";
import type { Lang } from "./academic-words";
import { quantities } from "./format/facts";
import { holds, isPlan, type Plan } from "./format/plan";
import type { Rules } from "./format/rules";
import { numerals, type Fact } from "./format/things";
import { fixQuotes } from "./format/typing";
import { readRule, runOwn, type OwnRule } from "./own-rules";
import { rules as wordRules, shorten, writer } from "./shorten";
import { textLanguage } from "./text";

/**
 * "Alles korrigieren": puts right in one go what has exactly one right answer. Fixed code and word lists
 * only, no language model: whatever needs a decision (a missing source, an unexplained sign, "krass") stays
 * open. Every change is listed, so people can look at each one.
 */
export type Why = "rule" | "style" | "short" | "typing";
export type Fix = { from: number; to: number; put: string; why: Why };
/** A change as it stands in the new text. */
export type Change = { from: number; to: number; old: string; now: string; why: Why };

/**
 * Everyday words with one replacement that fits whatever stands around it, so without those that need
 * another gender, ending or word order. Same form as in shorten-words.ts.
 */
const STRONG = "gut|schlecht|schwer|leicht|viele?|wenige?|spannend|interessant|wichtig|schwierig|teuer";
const SURE: Record<Lang, string> = {
  de: `
gekriegt|kriegen => bekommen
kriegt => bekommt
kriegten => bekamen
kriegte => bekam
nix => nichts
bloß => nur
sowieso|(?<!seit )eh => ohnehin
irgendwas => etwas
(?<!(?:den|mit|von|bei|aus|zu) )Kids => Kinder
Leute(n)? => Personen
Infos => Informationen
Info => Information
Unis => Universitäten
Uni => Universität
ein bisschen => etwas
(?:echt|voll)(?= (?:${STRONG})(?!\\p{L})) => sehr
super(?= (?:${STRONG})(?!\\p{L})) => sehr
unterm Strich => insgesamt
Pi mal Daumen => ungefähr
noch ?mal => noch einmal
erst ?mal => zunächst
dran => daran
drin => darin
drauf => darauf
drüber => darüber
drunter => darunter
raus(finden|zufinden|gefunden|kommen|kommt|gekommen|holen|geholt|gehen|geht|suchen|gesucht|nehmen|genommen|stellen|gestellt) => heraus$1
runter(laden|geladen|gehen|geht|gegangen|setzen|gesetzt|brechen|gebrochen|kommen) => herunter$1
rauf(setzen|gesetzt|laden|geladen) => herauf$1
rum(probieren|probiert|liegen) => herum$1
`,
  en: `
gonna => going to
wanna => want to
kinda|sorta => somewhat
super(?= (?:easy|hard|important|fast|slow|nice|interesting|useful)) => very
totally => completely
can['’]t => cannot
won['’]t => will not
(do|does|did|is|are|was|were|has|have|had|could|would|should|must|need)n['’]t(?! (?:I|you|he|she|it|we|they|the|this|that|these|those)(?!\\p{L})) => $1 not
(I|you|we|they)['’]ve => $1 have
(I|you|he|she|it|we|they)['’]ll => $1 will
(you|we|they)['’]re => $1 are
I['’]m => I am
let['’]s => let us
`,
};
/** "halt" only between two words: "Das ist halt so". */
const HALT = /(?<=\p{Ll} )halt(?= \p{Ll})(?!\p{Ll}* mal)/gu;

/** Good suggestions that can shift the meaning ("Zu jedem Zeitpunkt wurde gemessen"): only for people to take. */
const ASK = /zu jede[rm] Zeit|viele verschiedene|many different|as well as|(?:in|with) (?:relation|regards?) to|^quite$/iu;

const ONES: Record<Lang, string[]> = {
  de: "null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf".split(" "),
  en: "zero one two three four five six seven eight nine ten eleven twelve".split(" "),
};
const EDGE = "[\\p{L}\\p{N}\\p{M}_-]";
const upper = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

/** Words whose ending or gender depends on the noun after them: another noun might need another one. */
const DETERMINER = /(?<!\p{L})(?:der|die|das|den|dem|des|zum|zur|im|am|vom|beim|ins|ans|(?:k?ein|dies|jed|jen|welch|mein|dein|sein|ihr|unser|euer|eur|all|solch|manch)(?:e[nmrs]?)?)\s+$/iu;
const ADJECTIVE = /(?<!\p{L})\p{Ll}{2,}e[nmrs]?\s+$/u;
const tied = (before: string) => DETERMINER.test(before) || ADJECTIVE.test(before);
const noun = (s: string) => /^\p{Lu}\p{Ll}/u.test(s);
/** "Statt „Testversuch“ „Versuch“": the last part of a German noun gives it its gender. */
const sameHead = (a: string, b: string) => a.toLowerCase().endsWith(b.toLowerCase()) || b.toLowerCase().endsWith(a.toLowerCase());

/** All rules that hold for a text, wherever they were written: beside the text or in the guide. */
export function allRules(own: OwnRule[], rules: Rules, lang: Lang) {
  const out = [...own];
  for (const f of rules.free ?? []) {
    if (isPlan(f.plan)) out.push({ t: "plan", text: f.text, plan: f.plan });
    else {
      const r = readRule(f.text, lang);
      if (r) out.push(r);
    }
  }
  let layout: Rules = {};
  // What is set by hand counts more than what a sentence says.
  for (const r of out) if (r.t === "file") layout = { ...layout, ...r.rules };
  return { own: out, layout: { ...layout, ...rules } };
}

/** What a plan asks of numbers and units, where the text can simply be written the other way. */
const TITLE = /^\s*(?:#{1,6} |\d+(?:\.\d+)*\.?\s+\p{Lu}[^.!?;]{0,80}$)/u;
function byPlan(p: Plan, own: string, lang: Lang, first: (at: number) => boolean): Fix[] {
  // A rule for one chapter or for "at least three" does not say which places it means.
  if (p.some || p.amount || p.sections.length || (p.kind !== "quantity" && p.kind !== "numeral")) return [];
  const out: Fix[] = [];
  const wrong = (f: Fact, prop: string) => {
    const k = p.must.find((x) => x.prop === prop);
    return k && p.only.every((x) => holds(f, x) === true) && holds(f, k) === false ? k : undefined;
  };
  let at = 0;
  for (const line of own.split("\n")) {
    // "2 Theorie" is a chapter, not two theories.
    if (TITLE.test(line)) { at += line.length + 1; continue; }
    if (p.kind === "quantity") for (const q of quantities(line, "")) {
      const gap = wrong(q.fact, "space_before_unit"), sign = wrong(q.fact, "decimal_sign");
      if (gap) out.push({ from: at + q.gap.from, to: at + q.gap.to, put: gap.value ? "\u00a0" : "", why: "rule" });
      // "1.000 g" may be a thousand. Only what can be nothing but a decimal is changed.
      const m = /^(\d+)([.,])(\d+)/.exec(q.number);
      if (sign && m && sign.op === "is" && /^[.,]$/.test(String(sign.value)) && (m[3].length !== 3 || m[1] === "0")) out.push({ from: at + q.at + m[1].length, to: at + q.at + m[1].length + 1, put: String(sign.value), why: "rule" });
    }
    else for (const n of numerals(line)) {
      const k = wrong({ kind: "numeral", where: "", label: "", props: { value: n.value, digits: n.digits } }, "digits");
      const from = at + n.at, start = first(from);
      // "1 Probe" is "eine", "1 Versuch" is "ein": that needs the gender.
      if (!k || n.value < 2 || n.value > 12 || (!n.digits && start)) continue;
      const word = ONES[lang][n.value];
      out.push({ from, to: from + n.length, put: n.digits ? (start ? upper(word) : word) : String(n.value), why: "rule" });
    }
    at += line.length + 1;
  }
  return out;
}

function letters(how: Extract<OwnRule, { t: "case" }>["how"], s: string) {
  return how === "capitals" ? s.toUpperCase() : how === "lower" ? s.toLowerCase() : upper(s);
}

/** One round: every place that can be put right now, none of them overlapping. `text` has to be NFC. */
export function findFixes(text: string, ui: Lang, own: OwnRule[], layout: Rules): Fix[] {
  const lang = textLanguage(text, ui);
  const prose = ownWords(text);
  const { first, write } = writer(text, prose, lang);
  const heading = (at: number) => /^#{1,6} /.test(text.slice(text.lastIndexOf("\n", at - 1) + 1, at + 8));
  const sets: Record<Why, Fix[]> = { rule: [], style: [], short: [], typing: [] };
  const swap = (from: number, to: number, word: string, why: Why) => {
    const x = write(from, to, word);
    if (x?.put !== undefined) sets[why].push({ from, to: x.to, put: x.put, why });
  };

  for (const r of own) {
    if (r.t === "avoid" && r.use) {
      const esc = r.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
      const left = new RegExp(`^${EDGE}`, "u").test(r.word) ? `(?<!${EDGE})` : "", right = new RegExp(`${EDGE}$`, "u").test(r.word) ? `(?!${EDGE})` : "";
      for (const m of prose.matchAll(new RegExp(`${left}${esc}${right}`, r.word.length < 2 ? "gu" : "giu"))) {
        const stays = lang === "de" && noun(r.word) && noun(r.use) && !sameHead(r.word, r.use) && tied(prose.slice(Math.max(0, m.index - 30), m.index));
        if (!stays) swap(m.index, m.index + m[0].length, r.use, "rule");
      }
    } else if (r.t === "case") for (const a of runOwn(text, [r], lang)[0].at) sets.rule.push({ ...a, put: letters(r.how, text.slice(a.from, a.to)), why: "rule" });
    else if (r.t === "plan" && isPlan(r.plan)) sets.rule.push(...byPlan(r.plan, prose, lang, first));
  }

  for (const r of wordRules(`sure-${lang}`, SURE[lang])) for (const m of prose.matchAll(r.re)) {
    const word = r.to.replace("$1", m.slice(1).find((x) => x !== undefined) ?? "");
    // A capital in the middle of a sentence makes it another word: "der Halt", "Super 8".
    if (/^\p{Lu}/u.test(m[0]) && /^\p{Ll}/u.test(word) && !first(m.index)) continue;
    swap(m.index, m.index + m[0].length, word, "style");
  }
  for (const m of prose.matchAll(HALT)) if (lang === "de") swap(m.index, m.index + 4, "-", "style");
  for (const h of check(text, ui).marks) if (h.why === "!" && /[\p{L})]/u.test(text[h.from - 1] ?? "") && !/[?.]/.test(text[h.to] ?? "")) sets.style.push({ from: h.from, to: h.to, put: ".", why: "style" });
  // The check passes over "5!" and "60 °C!", which can be maths. Several in a row never are.
  for (const m of prose.matchAll(/(?<=[\p{L}\p{N})%])!{2,}(?![=?])/gu)) sets.style.push({ from: m.index, to: m.index + m[0].length, put: ".", why: "style" });
  for (const h of shorten(text, ui).ideas) if (h.part === "short" && h.put !== undefined && !ASK.test(text.slice(h.from, h.to))) sets.short.push({ from: h.from, to: h.to, put: h.put, why: "short" });

  // Spaces at the start of a line may be meant, and what ownWords() blanks out is not ours.
  for (const m of text.matchAll(/(?<=\S)( {2,})(?=\S)/g)) if (prose[m.index - 1] === text[m.index - 1] && !text.slice(text.lastIndexOf("\n", m.index) + 1, m.index).includes("|")) sets.typing.push({ from: m.index, to: m.index + m[0].length, put: " ", why: "typing" });
  if (layout.quotes) {
    let at = 0;
    for (const line of text.split("\n")) {
      const now = line.includes("`") ? line : fixQuotes(line, layout.quotes);
      for (let i = 0; i < line.length; i++) if (now[i] !== line[i]) sets.typing.push({ from: at + i, to: at + i + 1, put: now[i], why: "typing" });
      at += line.length + 1;
    }
  }

  // Nothing goes in that another rule forbids.
  const banned = own.filter((r) => r.t === "avoid");
  const fine = (f: Fix) => f.why === "typing" || !f.put.trim() || !banned.length || runOwn(f.put, banned, lang).every((r) => r.state !== "bad");
  const out: Fix[] = [];
  for (const why of ["rule", "style", "short", "typing"] as const) for (const f of sets[why].sort((a, b) => a.from - b.from || b.to - a.to)) {
    if (f.put === text.slice(f.from, f.to) || ((why === "style" || why === "short") && heading(f.from)) || !fine(f)) continue;
    if (!out.some((o) => (o.from < f.to && f.from < o.to) || o.from === f.from)) out.push(f);
  }
  return out.sort((a, b) => a.from - b.from);
}

export const put = (text: string, fixes: Fix[]) => {
  let out = "", at = 0;
  for (const f of fixes) {
    out += text.slice(at, f.from) + f.put;
    at = f.to;
  }
  return out + text.slice(at);
};

/** One change can make room for the next ("bloß echt gut"), so it goes round until nothing is left. */
export const ROUNDS = 5;
export function fixAll(input: string, ui: Lang, own: OwnRule[], rules: Rules): { text: string; changes: Change[] } {
  let text = input.normalize("NFC"), changes: Change[] = [];
  const all = allRules(own, rules, ui);
  for (let i = 0; i < ROUNDS; i++) {
    const fixes = findFixes(text, ui, all.own, all.layout);
    if (!fixes.length) break;
    const next = put(text, fixes);
    const move = (p: number) => p + fixes.reduce((n, f) => (f.to <= p ? n + f.put.length - (f.to - f.from) : n), 0);
    const fresh: Change[] = fixes.map((f) => {
      const from = move(f.from) - (f.from === f.to ? f.put.length : 0);
      return { from, to: from + f.put.length, old: text.slice(f.from, f.to), now: f.put, why: f.why };
    });
    changes = [...changes.map((c) => ({ ...c, from: move(c.from), to: move(c.to) })), ...fresh];
    text = next;
  }
  return { text, changes: changes.sort((a, b) => a.from - b.from) };
}
