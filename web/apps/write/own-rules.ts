import { sentences } from "./text";
import { ownWords, CITED } from "./academic";
import { check } from "./format/check";
import { named, textFacts } from "./format/facts";
import { readGuide } from "./format/guide";
import type { Model } from "./format/model";
import { kept, plainPlan } from "./format/plain";
import { isPlan, run, type Answer, type Kind, type Plan } from "./format/plan";
import { bare, whyNot } from "./format/why";
import { sanitize, type Rules } from "./format/rules";
import { fromText } from "./format/text-model";

/**
 * Rules people add themselves, written as a plain sentence ("k muss als Gleichgewichtskonstante erklärt
 * sein"). parse() reads such a sentence, phrase() writes it back in the one form that parse() always reads,
 * so a list of rules can be copied, sent and pasted.
 */
export type OwnRule =
  /** every sign has to be explained in the text, `as` says as what */
  | { t: "define"; signs: string[]; as: string }
  /** every sign in a formula, but not these */
  | { t: "formulas"; except: string[] }
  | { t: "avoid"; word: string; use: string }
  | { t: "need"; word: string }
  /** where the first is, the second has to be: in the same sentence or anywhere */
  | { t: "with"; word: string; mate: string; near: boolean }
  /** big or small letters in the whole text: every word, every letter, the start of each sentence */
  | { t: "case"; how: Case }
  /** about formulas, figures, headings, sentences …; no plan yet: only a language model can read it */
  | { t: "plan"; text: string; plan?: Answer; ai?: true }
  /** about the look of the whole file: margins, font, line spacing … */
  | { t: "file"; text: string; rules: Rules };
type Case = "initial" | "capitals" | "lower" | "starts";
type L = "de" | "en";
export type OwnResult = { rule: OwnRule; state: "ok" | "bad" | "unused"; /** what is missing */ missing: string[]; at: { from: number; to: number }[]; /** for rules about the file */ note?: string; places?: { text: string; where: string; value: string }[] };

/* ---------- sentence <-> rule ---------- */
const Q = "[„“”\"'»«‚‘’`]";
const clean = (s: string) => s.trim().replace(new RegExp(`^${Q}+|${Q}+$`, "g"), "").trim().slice(0, 80);
const bareNoun = (s: string) => clean(s.replace(/^\s*(?:die|der|das|den|dem|eine?[nmr]?|the|an?)\s+/i, ""));
const split = (s: string) => s.split(/\s*,\s*(?:und\s+|and\s+)?|\s+(?:und|and|&|sowie)\s+/).map(clean).filter(Boolean).slice(0, 30);
/** Kinds of things, not one thing: a rule about them needs more than looking for the word. */
const KINDS = /^(?:alle |all |jede[rs]? |every )?(?:abkürzungen?|fachbegriffe?|fachwörter|begriffe?|wörter|abbreviations?|terms?|words?|er|sie|es|text|it)$/i;
const DEFINED = "(?:erklärt|definiert|eingeführt|benannt|erläutert|beschrieben|explained|defined|introduced)";
const SIGNS = "(?:formelzeichen|konstanten?|variablen?|symbole?|größen|formula signs?|signs|symbols?|constants?|variables?)";

export function parse(line: string): OwnRule | null {
  const s = line.normalize("NFC").replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, "").replace(/^\s*(?:regel|rule)\s*:\s*/i, "").trim().replace(/[.!]+$/, "").replace(/\s+/g, " ").replace(/^(?:man muss|du musst|bitte|you must|you have to|please|always|immer) (?=.)/i, "").slice(0, 300);
  if (!s) return null;
  const m = (re: string) => new RegExp(`^${re}$`, "iu").exec(s);
  let x: RegExpExecArray | null;

  // "Alle Formelzeichen müssen erklärt sein, außer π und e", "Konstanten definieren"
  const except = "(?:,? \\(?(?:außer|bis auf|ausgenommen|except(?: for)?) (.+?)\\)?)?";
  if ((x = m(`(?:(?:alle|jedes?|jeder|sämtliche|all|every|each) )?(?:the )?(?:verwendeten? |benutzten? )?${SIGNS}(?: in (?:den )?(?:formeln|formulas))?(?: (?:muss|müssen|sollen?|sollten?|must|have to|has to|should))?(?: im text| in the text)?(?: be)? (?:${DEFINED}|definieren|erklären|einführen)(?: sein| werden)?${except}`))) return { t: "formulas", except: split(x[1] ?? "") };
  if ((x = m(`(?:define|explain) (?:(?:all|every|each) )?(?:the )?${SIGNS}${except}`))) return { t: "formulas", except: split(x[1] ?? "") };

  // instead of
  if ((x = m(`(?:statt|anstatt|anstelle von) ${Q}(.+?)${Q},? (?:(?:besser|lieber|immer) )?${Q}(.+?)${Q}(?: (?:schreiben|verwenden|benutzen|nehmen|sagen))?`))) return { t: "avoid", word: clean(x[1]), use: clean(x[2]) };
  if ((x = m("(?:statt|anstatt|anstelle von) (.+?)(?:,? (?:besser|lieber|immer))* ((?:„[^“”]+[“”])|(?:\"[^\"]+\")|\\S+(?: \\S+){0,4}?)(?: (?:schreiben|verwenden|benutzen|nehmen|sagen))?"))) return { t: "avoid", word: clean(x[1]), use: clean(x[2]) };
  if ((x = m("(.+?) statt (.+?)(?: (?:schreiben|verwenden|benutzen|nehmen|sagen))?"))) return { t: "avoid", word: clean(x[2]), use: clean(x[1]) };
  if ((x = m("(?:write|use|say) (.+?) instead of (.+)"))) return { t: "avoid", word: clean(x[2]), use: clean(x[1]) };
  if ((x = m("instead of (.+?),? (?:write|use|say) (.+)"))) return { t: "avoid", word: clean(x[1]), use: clean(x[2]) };

  // where one is, the other has to be
  if ((x = m("(?:wenn|falls|wo) (.+?) (?:vorkommt|steht|verwendet wird|genannt wird|erwähnt wird),? (?:(?:dann )?(?:muss|soll) )(?:auch )?(im selben satz |im gleichen satz )?(.+?)( im selben satz| im gleichen satz)? (?:vorkommen|stehen|dabeistehen|genannt werden|genannt sein|erwähnt werden|dabei sein)"))) return mate(x[1], x[3], !!(x[2] || x[4]));
  if ((x = m("(?:if|where|when) (.+?) (?:appears|is used|is mentioned),? (?:then )?(.+?) must (?:also )?(?:appear|be mentioned|be there|be used)( in the same sentence)?"))) return mate(x[1], x[2], !!x[3]);
  if ((x = m("(.+?) (?:nur|immer|only|always) (?:zusammen )?(?:mit|with) (.+?)(?: (?:verwenden|angeben|nennen|schreiben))?"))) return mate(x[1], x[2], true);

  // not at all
  const nope = "(?:nicht|nie|niemals|never|not)";
  if ((x = m(`(.+?) (?:${nope} (?:verwenden|benutzen|schreiben|nutzen|sagen)|vermeiden|ist verboten|ist nicht erlaubt|(?:darf|dürfen|soll|sollen|sollte) ${nope} (?:vorkommen|verwendet werden|benutzt werden|drin stehen|stehen)|must not (?:appear|be used)|is not allowed)`))) return { t: "avoid", word: clean(x[1].replace(/^das wort |^the word /i, "")), use: "" };
  if ((x = m("(?:keine?[nr]?|no|avoid|never use|do(?:n['’]t| not) use) (.+?)(?: (?:verwenden|benutzen|schreiben))?"))) return { t: "avoid", word: clean(x[1].replace(/^(?:das wort|the word) /i, "")), use: "" };

  // has to be explained
  const signs = (a: string, as: string): OwnRule | null => {
    const all = split(a.replace(/^(?:die |das |the )?(?:konstanten?|zeichen|variablen?|symbole?|formelzeichen|constants?|symbols?|variables?) /i, ""));
    return all.length && !all.some((w) => KINDS.test(w)) ? { t: "define", signs: all, as: bareNoun(as) } : null;
  };
  const must = "(?:muss|müssen|soll|sollen|sollte|sollten|must|has to|have to|should)";
  if ((x = m(`(.+?) ${must}(?: be)?(?: im text| in the text)? (?:als|as) (.+?)(?: irgendwie| somehow)? (?:${DEFINED})(?: sein| werden)?`))) return signs(x[1], x[2]);
  if ((x = m(`(.+?) ${must}(?: be)?(?: im text| in the text| irgendwo| irgendwie| somehow)* ${DEFINED}(?: sein| werden)?(?: (?:als|as) (.+))?`))) return signs(x[1], x[2] ?? "");
  if ((x = m("(.+?) (?:als|as) (.+?) (?:definieren|erklären|einführen)"))) return signs(x[1], x[2]);
  if ((x = m("(.+?) (?:definieren|erklären|einführen)"))) return signs(x[1], "");
  if ((x = m("(?:define|explain) (.+?)(?: as (.+))?"))) return signs(x[1], x[2] ?? "");

  // has to be there
  if ((x = m(`(?:der text|die arbeit|das protokoll|the text|the paper) ${must} (.+?)(?: enthalten| nennen| erwähnen)`)) || (x = m(`(?:the text|the paper) ${must} (?:contain|mention|include) (.+)`)) || (x = m(`(.+?) ${must}(?: im text| in the text)? (?:vorkommen|enthalten sein|genannt werden|genannt sein|erwähnt werden|drin sein|drin stehen|da sein|appear|be mentioned|be included)(?: in the text)?`))) {
    const word = clean(x[1].replace(/^(?:das wort|the word) /i, ""));
    return word && !KINDS.test(word) ? { t: "need", word } : null;
  }
  return null;
}
function mate(a: string, b: string, near: boolean): OwnRule | null {
  const word = clean(a), other = bareNoun(b);
  return word && other ? { t: "with", word, mate: other, near } : null;
}

/** The whole text in big or small letters. Rules about nouns only are left to others. */
function letters(line: string): OwnRule | null {
  const s = line.trim().toLowerCase().replace(/[.!]+$/, "").replace(/\s+/g, " ");
  const all = "(?:alles|(?:der )?(?:ganze |gesamte |komplette )?text|(?:die )?(?:ganze |gesamte )?arbeit|(?:alle|jedes) w(?:o|ö)rt(?:er)?|everything|(?:the )?(?:whole |entire )?text|(?:all|every) words?)";
  const verb = "(?: (?:muss|müssen|soll|sollen|sollte|sollten|ist|sind|wird|werden|must|should|has to|have to)(?: be)?)?", end = "(?: (?:sein|werden|stehen))?";
  const is = (how: string, who = all) => new RegExp(`^${who}${verb} (?:immer )?${how}${end}$`, "u").test(s);
  if (is("(?:(?:komplett |nur )?(?:in )?(?:großbuchstaben|versalien)(?: geschrieben)?|(?:in )?(?:all )?(?:caps|capitals|capital letters|upper ?case))")) return { t: "case", how: "capitals" };
  if (is("(?:groß ?(?:zu ?)?(?:geschrieben|schreiben)|groß|(?:groß|mit (?:einem )?großbuchstaben) (?:beginnen|anfangen)|capitali[sz]ed|(?:start|begin) with a capital(?: letter)?)")) return { t: "case", how: "initial" };
  if (is("(?:klein ?(?:zu ?)?(?:geschrieben|schreiben)|klein|(?:in )?kleinbuchstaben(?: geschrieben)?|(?:in )?lower ?case)")) return { t: "case", how: "lower" };
  if (is("(?:groß ?geschrieben|(?:groß|mit (?:einem )?großbuchstaben) (?:beginnen|anfangen)|(?:start|begin) with a capital(?: letter)?)", "(?:satzanfänge|(?:alle |jeder |every |all )?(?:sätze|satz|sentences?))")) return { t: "case", how: "starts" };
  return null;
}
/** Words that hint at the look or the parts of a paper: such a sentence is not about using a word. */
const FORMAL = /gliederung|ebene|contraction|kurzform|quellen|serif|formeln?(?!zeichen)|gleichung(?!s?konst|sgew)|abbildung|(?<!\p{L})bild|grafik|diagramm|tabelle|überschrift|kapitel|abs(?:a|ä)tz|(?<!\p{L})s(?:a|ä)tz|wörter|fußnote|seite|ränder|schrift|kursiv|fett|unterstr|zentr|bündig|verzeichnis|quelle|literatur|einheiten|komma|großbuch|kleinbuch|(?:groß|klein) ?(?:ge)?schr|format|farb|equations?|formulas?|abkürzung|fremdw|füllw|anglizism|umgangsspr|passiv|konjunktiv|zitat|aufzählung|person|-form|zeichen(?!\p{L})|klammer|zahlen|abbreviat|quotation|figure|table|heading|chapter|paragraph|sentence|footnote|margin|font|italic|bold|page|capital|citation|references/iu;
/** A rule about words that is surely meant like that. Sentences of a guide have to pass this. */
export const surely = (r: OwnRule, text: string) => r.t === "define" || r.t === "formulas" || r.t === "case" || QUOTED.test(text);
const QUOTED = /[„“”"»«‚‘]/;

/**
 * Any sentence as a rule, wherever people write it: about words, about letters, about the file. Null when no
 * fixed pattern reads it, then a language model may.
 */
export function readRule(line: string, lang: L, /** a language model is there for what patterns read only in part */ readable = false): OwnRule | null {
  const whole = line.normalize("NFC").replace(/^\s*(?:[-*•–]|\d+[.)])\s+/, "").replace(/\s+/g, " ").trim().slice(0, 300), text = bare(whole);
  if (!text) return null;
  const big = letters(text);
  if (big) return big;
  const plan = plainPlan(text);
  if (plan) return { t: "plan", text: whole, plan };
  const word = parse(text);
  // Four words in a row without quotation marks are half a sentence, not a word to look for.
  const long = word && (word.t === "avoid" || word.t === "need") && (word.word.split(" ").length > 3 || /(?<!\p{L})(?:sind|ist|zu|werden|muss|are|is|be)(?!\p{L})/iu.test(word.word));
  if (word && (word.t === "define" || word.t === "formulas" || QUOTED.test(text) || (!long && !FORMAL.test(text)))) return word;
  // "No page numbers" must not become "page numbers".
  if (!/(?<!\p{L})(?:nicht|kein(?:e[nmrs]?)?|ohne|nie|no|not|without|never)(?!\p{L})/iu.test(text)) {
    const g = readGuide(text, lang);
    if (Object.keys(g.rules).length && (!g.rest.length || !readable)) return { t: "file", text: whole, rules: g.rules };
  }
  const why = whyNot(text);
  return why ? { t: "plan", text: whole, plan: why } : null;
}

const list = (a: string[], and: string) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} ${and} ${a.at(-1)}`);
export function phrase(r: OwnRule, l: L): string {
  const de = l === "de";
  const q = (s: string) => (de ? `„${s}“` : `“${s}”`);
  switch (r.t) {
    case "case":
      return de ? { initial: "Alle Wörter müssen mit einem Großbuchstaben beginnen", capitals: "Der ganze Text muss in Großbuchstaben stehen", lower: "Der ganze Text muss klein geschrieben sein", starts: "Sätze müssen mit einem Großbuchstaben beginnen" }[r.how] : { initial: "All words must start with a capital letter", capitals: "The whole text must be in capital letters", lower: "The whole text must be in lower case", starts: "Sentences must start with a capital letter" }[r.how];
    case "plan": case "file":
      return r.text;
    case "define": {
      const many = r.signs.length > 1;
      return de ? `${list(r.signs, "und")} ${many ? "müssen" : "muss"} ${r.as ? `als ${r.as} ` : ""}erklärt sein` : `${list(r.signs, "and")} must be explained${r.as ? ` as ${r.as}` : ""}`;
    }
    case "formulas":
      return de ? `Alle Formelzeichen müssen erklärt sein${r.except.length ? `, außer ${list(r.except, "und")}` : ""}` : `All symbols must be explained${r.except.length ? `, except ${list(r.except, "and")}` : ""}`;
    case "avoid":
      return r.use ? (de ? `Statt ${q(r.word)} ${q(r.use)} schreiben` : `Write ${q(r.use)} instead of ${q(r.word)}`) : de ? `${q(r.word)} nicht verwenden` : `Do not use ${q(r.word)}`;
    case "need":
      return de ? `${q(r.word)} muss vorkommen` : `${q(r.word)} must appear`;
    case "with":
      return r.near ? (de ? `${q(r.word)} nur mit ${q(r.mate)}` : `${q(r.word)} only with ${q(r.mate)}`) : de ? `Wenn ${q(r.word)} vorkommt, muss auch ${q(r.mate)} vorkommen` : `If ${q(r.word)} appears, ${q(r.mate)} must also appear`;
  }
}

/** Rules from links, backups and saved sets are not trusted. */
export function sanitizeOwn(x: unknown): OwnRule[] {
  if (!Array.isArray(x)) return [];
  const str = (v: unknown) => (typeof v === "string" ? clean(v) : "");
  const strs = (v: unknown) => (Array.isArray(v) ? v.map(str).filter(Boolean).slice(0, 30) : []);
  return x.slice(0, 100).flatMap((r): OwnRule[] => {
    if (!r || typeof r !== "object") return [];
    const word = str(r.word);
    if (r.t === "define" && strs(r.signs).length) return [{ t: "define", signs: strs(r.signs), as: str(r.as) }];
    if (r.t === "formulas") return [{ t: "formulas", except: strs(r.except) }];
    if (r.t === "avoid" && word) return [{ t: "avoid", word, use: str(r.use) }];
    if (r.t === "need" && word) return [{ t: "need", word }];
    if (r.t === "with" && word && str(r.mate)) return [{ t: "with", word, mate: str(r.mate), near: r.near === true }];
    if (r.t === "case" && ["initial", "capitals", "lower", "starts"].includes(r.how)) return [{ t: "case", how: r.how }];
    const text = typeof r.text === "string" ? r.text.trim().slice(0, 300) : "";
    if (r.t === "plan" && text) {
      return [{ t: "plan", text, ...kept(text, r.plan, r.ai === true) }];
    }
    const rules = r.t === "file" && text ? sanitize(r.rules) : {};
    if (Object.keys(rules).length) return [{ t: "file", text, rules }];
    return [];
  });
}

/* ---------- checking ---------- */
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const EDGE = "\\p{L}\\p{N}_";
/** A word or phrase with its usual endings. Short ones ("man", "k") count only exactly as typed. */
function wordRe(w: string, loose = false) {
  const short = w.length <= 3;
  const body = esc(w).replace(/ /g, "\\s+");
  const left = /^[\p{L}\p{N}]/u.test(w) && !(loose && !short) ? `(?<![${EDGE}])` : "";
  const right = /[\p{L}\p{N}]$/u.test(w) && !(loose && !short) ? `${short ? "" : "(?:e[nmrs]?|n|s)?"}(?![${EDGE}])` : "";
  // "man" also at the start of a sentence, but "k" is not "K".
  return new RegExp(`${left}${body}${right}`, short && w.length < 2 ? "gu" : "giu");
}
/** "mit Zahl", "mit Einheit", "mit Quelle" mean any number, unit or reference. */
function mateRe(w: string): RegExp {
  if (/^(?:einer? )?(?:zahl|wert|zahlenwert|number|value)$/i.test(w)) return /\d/;
  if (/^(?:einheit|unit)$/i.test(w)) return /\d\s?(?:%|‰|°\s?C?|[µμnmckMG]?(?:mol|g|m|l|L|s|J|V|A|K|Pa|Hz|W|N|M|bar|eV|cal|h|min)(?![\p{L}]))/u;
  if (/^(?:quelle|beleg|quellenangabe|source|reference|citation)$/i.test(w)) return CITED;
  return new RegExp(wordRe(w, true).source, wordRe(w, true).flags.replace("g", ""));
}

/** Capitalised words in front of a sign that are no name for it. */
const NO_NAME = /^(?:Then|When|Where|With|That|This|Thus|Hence|Both|Here|Also|Since|While|From|Because|Constants?|Values?|Steigt|Sinkt|Fällt|Beträgt|Bleibt|Wird|Wurden?|Während|Solange|Sobald|Obwohl|Deshalb|Dadurch|Zudem|Danach|Dazu|Erst|Dabei|Wenn|Damit|Hier|Hierbei|Sind|Aber|Also|Dann|Falls|Wobei|Beide|Somit|Daher|Dass|Weil|Nach|Sowie|Oder|Über|Unter|Durch|Konstanten?|Werte?s?|Größen?|Variablen?|Parameters?|Zeichens?|Symbols?|Symbole|Buchstaben?|Formelzeichens?|Faktors?|Formel|Gleichung|Reaktion|Fall|Abbildung|Tabelle|Kapitel|Punkt|Probe|Gruppe|Teil|Anhang)$/;
const NO_NAME_EN = /^(?:constants?|values?|variables?|parameters?|symbols?|signs?|letters?|factors?|equations?|reactions?|figure|table|sample|group|part|where|with|that|then|when|also|and|from|than|both|have|does|this|given|find|increasing|decreasing|because|while|since|using)$/i;

type Sign = { base: string; re: string };
/** K, K_c, K_{c}, $K$, \Delta … : the ways the same sign is written. */
function sign(s: string): Sign {
  const t = s.replace(/^\$+|\$+$/g, "").replace(/[{}]/g, "").replace(/\\(?:mathrm|text|mathit)/g, "");
  const m = /^(.+?)_(.+)$/.exec(t);
  const base = m ? m[1] : t;
  const sub = m ? `(?:_\\{?(?:\\\\(?:mathrm|text)\\{)?${esc(m[2])}\\}{0,2}|${esc(m[2])}|${esc(lower(m[2]))})` : "(?:_\\{?[^\\s}]{1,8}\\}{0,2}|[₀-₉ₐ-ₜ]+)?";
  return { base, re: `${esc(base)}${sub}` };
}
const LOWER: Record<string, string> = { 0: "₀", 1: "₁", 2: "₂", 3: "₃", 4: "₄", 5: "₅", 6: "₆", 7: "₇", 8: "₈", 9: "₉", a: "ₐ", e: "ₑ", m: "ₘ", p: "ₚ", s: "ₛ", t: "ₜ", i: "ᵢ" };
const lower = (s: string) => [...s].map((c) => LOWER[c] ?? c).join("");
const LATEX: Record<string, string> = { "\\alpha": "α", "\\beta": "β", "\\gamma": "γ", "\\Delta ": "Δ", "\\Delta": "Δ", "\\delta": "δ", "\\varepsilon": "ε", "\\epsilon": "ε", "\\eta": "η", "\\theta": "θ", "\\kappa": "κ", "\\lambda": "λ", "\\mu": "μ", "\\nu": "ν", "\\pi": "π", "\\rho": "ρ", "\\sigma": "σ", "\\tau": "τ", "\\varphi": "φ", "\\phi": "φ", "\\omega": "ω", "\\Omega": "Ω" };
const latexOf = (base: string) => Object.entries(LATEX).filter(([, g]) => g === base).map(([c]) => esc(c.trim()));

/** Where the sign stands for a quantity: not the Kelvin in "298 K", not the "z" in "z. B.", not an initial. */
function uses(text: string, s: Sign): { from: number; to: number }[] {
  const names = [s.re, ...latexOf(s.base).map((c) => `${c}(?![a-zA-Z])`)].join("|");
  const out: { from: number; to: number }[] = [];
  for (const m of text.matchAll(new RegExp(`(?<![${EDGE}\\\\'’])(?:${names})(?![${EDGE}'’])`, "gu"))) {
    const before = text.slice(Math.max(0, m.index - 24), m.index), after = text.slice(m.index + m[0].length, m.index + m[0].length + 14);
    if (s.base.length === 1) {
      if (/\d\s?$/.test(before) && !/^\s*[=·*]/.test(after)) continue; // a unit
      if (/\d\s?(?:[a-zA-Zµ]{1,3}[⁻⁰-⁹\-\d]*\s?[·/* ]\s?\(?)+$/.test(before)) continue; // "8,314 J/(mol K)"
      if (/^\.\s?\p{L}{1,3}\./u.test(after) || /\p{L}\.\s?$/u.test(before)) continue; // "z. B."
      if (/,\s$/.test(before) && /^\.(?:\s*[,(&;]|\s\p{Lu}\.)/u.test(after)) continue; // "Müller, K. (2020)"
    }
    out.push({ from: m.index, to: m.index + m[0].length });
  }
  return out;
}

/** Is there a place that says what the sign means? With `as` it has to say just that. */
function explained(text: string, s: Sign, as: string, all: { text: string }[]): boolean {
  const names = [s.re, ...latexOf(s.base).map((c) => `${c}(?![a-zA-Z])`)].join("|");
  const z = `(?<![${EDGE}\\\\])\\(?\\$?(?:${names})\\$?(?![${EDGE}])`;
  const is = (re: string, flags = "u") => new RegExp(re, flags).test(text);
  if (as) {
    const want = wordRe(as, true), here = new RegExp(z, "u");
    return all.some((x) => x.text.split(/(?<=[.!?])\s+(?=\p{Lu}\p{Ll})/u).some((y) => new RegExp(want.source, "iu").test(y) && here.test(y)));
  }
  const noun = "\\p{L}[\\p{L}-]{3,}";
  // "k = Gleichgewichtskonstante", "k: …", a line of a list of symbols
  if (is(`${z}\\s*(?:=|:|→|≙|–|\\||\\t)\\s*(?:(?:die|der|das|the|an?|eine?)\\s+)?${noun}`)) return true;
  // "k ist die …", "k bezeichnet …"
  if (is(`${z}\\s*,?\\s+(?:(?:ist|sei|war|is|be|being)\\s+(?:\\p{Ll}+\\s+){0,2}?(?:die|der|das|eine?|the|an?)|bezeichnet|bezeichne|beschreibt|bedeutet|entspricht\\s+de[rm]|steht\\s+(?:\\p{Ll}+\\s+){0,2}für|stellt|denotes|represents|describes|means|stands\\s+for|refers\\s+to)\\s+\\p{L}`)) return true;
  // "k (Gleichgewichtskonstante)", "Gleichgewichtskonstante (k)"
  if (is(`${z}\\s*\\((?!\\s*\\d)[^()]*${noun}[^()]*\\)`)) return true;
  // "wobei T die Temperatur, R die Gaskonstante ist"
  if (all.some((x) => /(?:^|[^\p{L}])(?:wobei|mit|dabei|hierbei|hier|sei|seien|sind|where|with|here|let)(?![\p{L}])/iu.test(x.text) && new RegExp(`${z}\\s+(?:für\\s+)?(?:die|der|das|den|dem|the|an?|eine?n?)\\s+\\p{L}`, "u").test(x.text))) return true;
  // "wird als k bezeichnet", "denoted by k"
  if (is(`(?:als|mit|durch|as|by)\\s+${z}\\s+(?:bezeichnet|abgekürzt|angegeben|beschrieben)|(?:denoted|called|written|abbreviated)\\s+(?:by|as)?\\s*${z}`)) return true;
  // "die Gleichgewichtskonstante K", "the rate constant k"
  for (const m of text.matchAll(new RegExp(`(\\p{L}[\\p{L}-]{3,})\\s+\\(?${z}`, "gu"))) if (/^\p{Lu}/u.test(m[1]) && !NO_NAME.test(m[1])) return true;
  for (const m of text.matchAll(new RegExp(`(?<![\\p{L}])(?:[Tt]he|[Aa]n?)\\s+(?:(\\p{Ll}+)\\s+)?(\\p{Ll}[\\p{L}-]{3,})\\s+\\(?${z}`, "gu"))) if (!NO_NAME_EN.test(m[2]) || (m[1] && /^constants?$|^factor$|^parameter$/.test(m[2]) && !/^(?:same|new|other|given|following|unknown)$/.test(m[1]))) return true;
  return false;
}

const FUNCTIONS = new Set("ln lg log exp sin cos tan lim max min mod det konst const mol pH pOH pKs pKa".split(" "));
const FREE = new Set(["π", "e", "i", "j", "d", "∑", "Σ", "∏", "∂"]);
/** The signs of all formulas: between $ … $, and around an equals sign in the text. */
export function formulaSigns(text: string): Map<string, { from: number; to: number }> {
  const out = new Map<string, { from: number; to: number }>();
  const take = (src: string, at: number) => {
    // Species in square brackets, chemical equations, text and units are no quantities.
    const s = src.replace(/\\(?:ce|text|mathrm|operatorname|label|tag|begin|end|mathsf|si|SI|unit|qty)\*?\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|\[[^[\]]*\]/g, (m) => " ".repeat(m.length))
      .replace(/\d[\d.,]*\s*(?:[µμnmckMG]?(?:mol|g|m|l|L|s|J|V|A|K|Pa|Hz|W|N|M|C|bar|eV|h|min)(?![\p{L}])[⁻⁰-⁹]*(?:\s*[/·*]\s*\(?)?[)\s]*)+/gu, (m) => " ".repeat(m.length));
    for (const m of s.matchAll(/\\([a-zA-Z]+)|(Δ?\p{L}+)(?:_\{?([^\s{}^=+*/()]{1,8})\}?|([₀-₉ₐ-ₜ]+))?/gu)) {
      let base = m[1] ? LATEX[`\\${m[1]}`] : m[2];
      if (!base || base === "Δ" || FUNCTIONS.has(base)) continue;
      // "dT" is the change of T, "ΔH" the change of H; two letters side by side are two signs.
      const parts = [...base].length === 1 ? [base] : /^Δ\p{L}$/u.test(base) ? [base] : /^d\p{L}$/u.test(base) ? [base.slice(1)] : [...base].length === 2 && !/^\p{Lu}\p{Ll}$/u.test(base) ? [...base] : [];
      for (base of parts) if (!FREE.has(base) && !out.has(base)) out.set(base, { from: at + m.index, to: at + m.index + m[0].trimEnd().length });
    }
  };
  const noMath = text.replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+)\$/g, (m, a, b, at: number) => {
    take(a ?? b, at + (a !== undefined ? 2 : 1));
    return " ".repeat(m.length);
  });
  // Around "=": as far as there are only single letters, numbers and signs of arithmetic.
  const piece = "(?:(?:nRT|RT|kT|nR|mc|dt|ln|lg|log|exp|Δ?\\p{L}(?:_\\{?[\\p{L}\\p{N},]{1,8}\\}?|[₀-₉ₐ-ₜ]+)?)(?!\\p{L})|\\d[\\d.,]*|\\[[^\\]\\n]{1,20}\\]|[-+−–·*×/^()²³⁰-⁹⁻°])";
  for (const m of noMath.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(?:${piece}[ \\t]*){1,40}=[ \\t]*(?:(?:${piece}|=)[ \\t]*){1,60}(?![\\p{L}])`, "gu"))) take(m[0], m.index);
  return out;
}

/** Words with the wrong letters. Units, signs and single letters of formulas are no words. */
function wrongCase(text: string, how: Case): { from: number; to: number }[] {
  if (how === "starts") {
    const out: { from: number; to: number }[] = [];
    let at = 0;
    for (const s of sentences(text)) {
      const from = text.indexOf(s, at), first = /^[^\p{L}\d]*(\p{Ll}\p{L}*)/u.exec(s);
      at = from + s.length;
      if (first && !/^[-*+]\s/.test(s)) out.push({ from: from + first[0].length - first[1].length, to: from + first[0].length });
    }
    return out;
  }
  const bad = { initial: /^\p{Ll}/u, capitals: /\p{Ll}/u, lower: /\p{Lu}/u }[how];
  return [...text.matchAll(/\p{L}[\p{L}'’]+/gu)].filter((m) => bad.test(m[0].replaceAll("ß", how === "capitals" ? "" : "ß")) && !/\d\s?$|\$[^$\n]*$/.test(text.slice(Math.max(0, text.lastIndexOf("\n", m.index) + 1), m.index))).map((m) => ({ from: m.index, to: m.index + m[0].length }));
}

/** What a plain text shows as well as a file: when there is none, there really is none. */
const IN_TEXT = new Set<Kind>(["sentence", "quantity", "abbreviation", "citation", "quotation", "word", "numeral"]);
/** `model`: the Word file or PDF the text comes from. Without it, only what is written can be checked. */
export function runOwn(input: string, rules: OwnRule[], lang: L = "de", model?: Model): OwnResult[] {
  if (!rules.length) return [];
  const own = ownWords(input), math = ownWords(input, true);
  const parts = (t: string) => {
    const out: { from: number; text: string }[] = [];
    let at = 0;
    for (const s of sentences(t)) {
      const from = t.indexOf(s, at);
      if (from < 0) continue;
      at = from + s.length;
      out.push({ from, text: s });
    }
    return out;
  };
  // A list of symbols explains line by line, a sentence can run over a formula of its own.
  const all = [...parts(math), ...math.split("\n").filter((x) => !/[.!?]\s+\p{Lu}\p{Ll}/u.test(x)).map((text) => ({ from: 0, text }))];
  const prose = parts(own);
  const places = (re: RegExp) => [...own.matchAll(re)].map((m) => ({ from: m.index, to: m.index + m[0].length }));
  let facts: ReturnType<typeof textFacts> | null = null;
  const onlyFile = lang === "de" ? (model ? "In dieser Datei nicht zu erkennen." : "Das zeigt nur die Word-Datei. Zieh sie hierher, dann wird es geprüft.") : model ? "This file does not show it." : "Only the Word file shows this. Drop it here to have it checked.";
  const find = (places: { text: string }[]) => {
    let from = 0;
    return places.flatMap(({ text }) => {
      const at = text ? input.indexOf(text, from) : -1;
      if (at < 0) return [];
      from = at + 1;
      return [{ from: at, to: at + text.length }];
    });
  };
  return rules.map((rule): OwnResult => {
    if (rule.t === "case") {
      const at = wrongCase(own, rule.how);
      return { rule, state: at.length ? "bad" : /\p{L}/u.test(own) ? "ok" : "unused", missing: [], at };
    }
    if (rule.t === "plan") {
      if (!isPlan(rule.plan)) return { rule, state: "unused", missing: [], at: [] };
      const known = model?.facts;
      const r = run(rule.plan, named(rule.text, known ?? (facts ??= textFacts(input))), lang);
      if (r.state === "open") return { rule, state: "unused", missing: [], at: [], note: known || (IN_TEXT.has(rule.plan.kind) && !facts?.some((f) => f.kind === (rule.plan as Plan).kind)) ? r.found : onlyFile };
      return { rule, state: r.state, missing: [], at: find(r.places), note: [r.found, r.note].filter(Boolean).join(". "), places: r.places };
    }
    if (rule.t === "file") {
      const all = check(model ?? fromText(input), rule.rules, lang);
      const bad = all.filter((r) => r.state === "bad"), places = bad.flatMap((r) => r.places).filter((p) => p.text || p.where);
      if (!bad.length && all.some((r) => r.state === "open")) return { rule, state: "unused", missing: [], at: [], note: onlyFile };
      return { rule, state: bad.length ? "bad" : "ok", missing: [], at: find(places), note: (bad.length ? bad : all).map((r) => r.found).filter(Boolean).join(". "), places };
    }
    const missing: string[] = [];
    let at: OwnResult["at"] = [], used = false;
    if (rule.t === "define") {
      for (const x of rule.signs) {
        const s = sign(x), u = uses(math, s);
        used ||= u.length > 0;
        if (u.length && !explained(math, s, rule.as, all)) { missing.push(x); at.push(u[0]); }
      }
    } else if (rule.t === "formulas") {
      const signs = formulaSigns(math);
      used = signs.size > 0;
      const ok = new Set(rule.except.map((x) => sign(x).base));
      for (const [x, p] of signs) if (!ok.has(x) && !explained(math, sign(x), "", all)) { missing.push(x); at.push(p); }
    } else if (rule.t === "avoid") {
      at = places(wordRe(rule.word));
      used = true;
      if (at.length) missing.push(rule.word);
    } else if (rule.t === "need") {
      used = true;
      if (!wordRe(rule.word, true).test(math)) missing.push(rule.word);
    } else {
      const re = mateRe(rule.mate), word = wordRe(rule.word);
      if (rule.near) for (const p of prose) {
        const hits = [...p.text.matchAll(word)];
        used ||= hits.length > 0;
        // The original sentence: quotes and formulas may hold the number or the source.
        if (hits.length && !re.test(p.text + input.slice(p.from + p.text.length, p.from + p.text.length + 6).replace(/\n[^]*/, ""))) at.push(...hits.map((m) => ({ from: p.from + m.index, to: p.from + m.index + m[0].length })));
      } else {
        const hits = places(word);
        used = hits.length > 0;
        if (used && !re.test(math)) at = hits.slice(0, 1);
      }
      if (at.length) missing.push(rule.mate);
    }
    return { rule, state: missing.length ? "bad" : used ? "ok" : "unused", missing, at };
  });
}
