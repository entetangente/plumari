/** Plain sentences, read without a model. Every word must be understood, otherwise there is no plan. */
import { c, isPlan, KINDS, NUMBERS, sanitizeAnswer, sanitizePlan, SIGNS, stillFits, type Answer, type Condition, type Kind, type Plan } from "./plan";
import { roles, type Role } from "./things";
import { bare } from "./why";

const SUBJECT: [Kind, RegExp][] = [
  ["figure_or_table", /^(?:(?:abbildungen|figures) (?:und|and) (?:tabellen|tables)|(?:tabellen|tables) (?:und|and) (?:abbildungen|figures))/],
  ["caption", /^(?:beschriftung(?:en)?|captions?)/], ["footnote", /^(?:fußnoten?|footnotes?)/], ["quotation", /^(?:(?:wörtliche[sn]?|direkte[sn]?) zitate?|(?:direct )?quotations?)/], ["citation", /^(?:quellenangaben?|(?:in-text )?citations?)/], ["word", /^(?:w(?:o|ö)rt(?:er)?(?! mit)|words?)/],
  ["reference", /^(?:literaturverzeichnis|quellenverzeichnis|quellen?|literaturangaben?|references?|bibliography|sources?)/],
  ["formula", /^(?:formeln?|gleichung(?:en)?|formulas?|equations?)/], ["figure", /^(?:abbildung(?:en)?|bild(?:er)?|gra(?:f|ph)iken?|graphen|diagramme?|figures?|charts?)/], ["table", /^(?:tabellen?|tables?)/],
  ["section", /^(?:kapitel|hauptkapitel|chapters?)/],
  ["heading", /^(?:überschrift(?:en)?|headings?)/], ["sentence", /^(?:satz|sätze|sentences?)/], ["paragraph", /^(?:absatz|absätze|paragraphs?)/], ["abbreviation", /^(?:abkürzung(?:en)?|abbreviations?)/],
];
const NOT = /^(?:nicht|kein(?:e[nmrs]?)?|nie(?:mals)?|not|never)$/;
const FILL = /^(?:alle|jede[rsnm]?|die|der|das|den|sämtliche|all|each|every|the|müssen|muss|sollen|soll|sollten|sollte|dürfen|darf|sind|ist|sein|werden|wird|haben|hat|stehen|steht|must|should|may|be|are|is|have|has|immer|stets|auch|always|also|bitte|braucht|brauchen|beginnt|beginnen|fängt|fangen|an|enden|endet|enthalten|enthält|needs?|starts?|begins?|gesetzt|geschrieben|formatiert)$/;
const MODAL = /^(?:müssen|muss|sollen|soll|sollten|sollte|sind|ist|must|should|are|is|werden|wird|haben|stehen)$/;
const PHRASES: [RegExp, (kind: Kind, m: RegExpExecArray) => Condition | null][] = [
  [/^(?:zentriert|mittig|cent(?:er|re)d)/, () => c("align", "is", "center")],
  [/^(?:linksbündig|left[- ]aligned)/, () => c("align", "is", "left")],
  [/^(?:rechtsbündig|right[- ]aligned)/, () => c("align", "is", "right")],
  [/^(?:(?:im )?blocksatz|justified)/, () => c("align", "is", "justify")],
  [/^(?:kursiv(?: geschrieben| gesetzt| gedruckt)?|(?:in )?italics?)/, () => c("italic", "is", true)],
  [/^(?:fett(?:gedruckt| gedruckt| geschrieben| gesetzt)?|(?:in )?bold)/, () => c("bold", "is", true)],
  [/^(?:fortlaufend (?:nummeriert|numbered)|durchnummeriert|(?:numbered consecutively|consecutively numbered))/, () => c("consecutive", "is", true)],
  [/^mit (?:einer )?(?:fortlaufende[nr]|durchgehende[nr]) nummer(?:n|ierung)?/, () => c("consecutive", "is", true)],
  [/^(?:nummeriert|numbered)/, () => c("numbered", "is", true)],
  [/^(?:unterstrichen|underlined)/, () => c("underlined", "is", true)],
  [/^(?:in )?(schwarz|blau|rot|grün|grau|black|blue|red|green|gr[ae]y)(?:er farbe| gedruckt| geschrieben)?/, (_, m) => c("color", "is", { schwarz: "black", blau: "blue", rot: "red", grün: "green", grau: "gray", grey: "gray" }[m[1]] ?? m[1])],
  [/^(?:in )?(?:alphabetisch(?:e[rn]? reihenfolge)?(?: sortiert| geordnet)?|(?:sorted )?alphabetically(?: sorted)?|(?:in )?alphabetical order)/, () => c("sorted", "is", true)],
  [/^(?:eine )?doi(?: haben| enthalten)?/, () => c("has_doi", "is", true)],
  [/^(?:im text zitiert|cited in the text)/, () => c("cited", "is", true)],
  [/^(?:mit |eine )?(?:quellenangabe|quelle|beleg|citation)/, () => c("has_citation", "is", true)],
  [/^(?:eine )?seitenzahl/, (k) => (k === "citation" ? c("has_page", "is", true) : null)],
  [/^(\d+(?:[.,]5)?) ?(?:pt|punkt)(?: groß)?(?! (?:abstand|space))/, (_, m) => c("size", "=", Number(m[1].replace(",", ".")))],
  [/^(\d+(?:[.,]\d)?) ?pt abstand (davor|danach|darüber|darunter)/, (_, m) => c(/vor|über/.test(m[2]) ? "space_before" : "space_after", "=", Number(m[1].replace(",", ".")))],
  [/^(?:einzeilig|single[- ]spaced)/, () => c("line_spacing", "=", 1)],
  [/^mit (?:einem )?punkt(?: (?:enden|abgeschlossen))?|^(?:end with a (?:period|full stop))/, () => c("text", "ends_with", ".")],
  [/^mit (?:einem )?(?:großbuchstaben|großen buchstaben) (?:beginnen|anfangen|beginnt)|^(?:start|begin) with a capital(?: letter)?/, () => c("letters", "is", "initial")],
  [/^(?:groß ?geschrieben|capitali[sz]ed)/, () => c("letters", "is", "initial")],
  [/^(?:klein ?geschrieben|(?:in )?(?:kleinbuchstaben|lower ?case))/, () => c("letters", "is", "lower")],
  [/^(?:im|in das|ins|in einem|in the|in a) (formel|gleichungs|abbildungs|tabellen|abkürzungs)?(?:verzeichnis|list of (?:formulas|equations|figures|tables|abbreviations))(?: (?:aufgeführt|aufgelistet|enthalten|eingetragen|genannt|auftauchen|vorkommen|erscheinen|aufgenommen|listed))?/, (k, m) => (!m[1] || { formel: "formula", gleichungs: "formula", abbildungs: "figure", tabellen: "table", abkürzungs: "abbreviation" }[m[1]] === k ? c("listed", "is", true) : null)],
  [/^(?:im text (?:erwähnt|genannt|referenziert)|(?:mentioned|referred to) in the text)/, () => c("mentioned", "is", true)],
  [/^(?:in |nur (?:in )?)(?:großbuchstaben|versalien|capitals|capital letters|upper ?case)(?: geschrieben)?/, () => c("letters", "is", "capitals")],
  [/^auf (?:einer )?neuen seite (?:beginnen|anfangen|starten|stehen)|^auf (?:einer )?neuen seiten?|^on a new page/, () => c("new_page", "is", true)],
  [/^(?:die |ihre )?(?:beschriftung|bildunterschrift|überschrift|caption) (darüber|darunter|oben|unten|above|below)/, (_, m) => c("caption_position", "is", /^(?:darüber|oben|above)/.test(m[1]) ? "above" : "below")],
  [/^(?:(?:mit )?(?:eine[rn]? )?(?:beschriftung|benennung|bildunterschrift|tabellenüberschrift)|a caption)/, () => c("caption", "not_empty", "")],
  [/^(höchstens|maximal|mindestens|länger als|kürzer als|mehr als|weniger als|at most|at least|longer than|shorter than|more than|fewer than) (\d+|\p{L}+) (wörter|worte|words|zeichen|buchstaben|characters|sätze|sentences)(?: lang| long)?/u, (k, m) => {
    const n = count(m[2]), prop = /^w/.test(m[3]) ? "words" : /^s/.test(m[3]) ? "sentences" : "chars";
    return n ? c(prop, /mind|least/.test(m[1]) ? ">=" : /länger|mehr|longer|more/.test(m[1]) ? ">" : /kürzer|weniger|shorter|fewer/.test(m[1]) ? "<" : "<=", n) : null;
  }],
  [/^(?:beim ersten (?:mal|auftreten|vorkommen|gebrauch|auftauchen) )?(?:erklärt|ausgeschrieben|eingeführt|explained)/, (k) => (k === "abbreviation" ? c("explained", "is", true) : null)],
];
const count = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUMBERS[s]);

const THING = "(?:die |alle |sämtliche |the |all )?(?:abbildungen|bilder|graphen|grafiken|graphiken|diagramme|tabellen|formeln|gleichungen|figures|charts|tables|formulas|equations)";
const LISTED = new RegExp(`^(${THING}(?:(?:, | und | sowie | and |, and )${THING})+) (.+)$`, "iu");
/** "Tabellen, Graphen und Formeln müssen …" is one rule for each of them. */
export function oneEach(line: string): string[] {
  const m = LISTED.exec(line.trim());
  const names = m?.[1].split(/, and |, | und | sowie | and /i) ?? [];
  // Figures and tables together are one thing that plans know.
  if (!m || names.length < 2 || /^\S+ (?:und|and) \S+$/i.test(m[1]) && /tab/i.test(m[1]) && !/form|gleich|equa/i.test(m[1])) return [line];
  return names.map((n) => `${n[0].toUpperCase()}${n.slice(1)} ${m[2]}`);
}

const plan = (kind: Kind, must: Condition[], more: Partial<Plan> = {}) => sanitizePlan({ kind, sections: [], only: [], must, some: false, ...more });
/** Things that can be forbidden or limited as a whole, by the property that counts them. */
const COUNTED: [string, RegExp][] = [
  ["count_footnote", /^(?:fußnoten?|footnotes?)$/], ["count_figure", /^(?:abbildung(?:en)?|bild(?:er)?|figures?)$/], ["count_table", /^(?:tabellen?|tables?)$/], ["count_formula", /^(?:formeln?|gleichung(?:en)?|formulas?|equations?)$/],
  ["count_abbreviation", /^(?:abkürzung(?:en)?|abbreviations?)$/], ["count_quotation", /^(?:(?:wörtlichen?|direkten?) zitate?|(?:direct )?quotations?)$/], ["count_reference", /^(?:quellen?|literaturangaben?|literaturquellen|sources?|references?)$/], ["count_section", /^(?:kapitel|chapters?)$/],
];
const SIDE = { links: "margin_left", rechts: "margin_right", oben: "margin_top", unten: "margin_bottom", left: "margin_left", right: "margin_right", top: "margin_top", bottom: "margin_bottom" };
const chapterOf = (s: string) => ({ s: s.replace(/^(?:das|die|der|dem|den|the) /, "").replace(/^(?:kapitel|chapter) /, "").replace(/[„“”"]/g, "").trim() });

/** Only the words the rule is about: who forbids "wir" may still allow "ich". */
const person = (s: string): Plan | null =>
  /^ich[- ]?form$/.test(s) ? plan("sentence", [c("text", "not_contains", "ich|mich|mir|mein")]) : /^wir[- ]?form$/.test(s) ? plan("sentence", [c("text", "not_contains", "wir|uns|unser")])
    : /^(?:ich-? ?(?:oder|und|\/) ?wir-?form|erste[nr]? person|1\. person|first person)$/.test(s) ? plan("sentence", [c("first_person", "is", false)]) : null;

/** Sentences with an order of their own: how often, in which order, not at all. */
function special(s: string): Plan | null {
  // "X haben hier nichts verloren", "X sind verboten", "auf X verzichten" all mean "keine X".
  const no = /^(.+?) (?:haben|hat|sind|ist|gehören|gehört)(?: (?:in|im|hier)(?: (?:der|dem|die|einer|einem))?(?: (?:arbeit|text|protokoll|bericht))?)? (?:nichts (?:verloren|zu suchen)|verboten|nicht erlaubt|tabu|unerwünscht|zu vermeiden|not allowed|forbidden)$/.exec(s) ?? /^auf (.+?) (?:ist zu |muss |soll )?(?:verzichten|verzichtet werden)$/.exec(s) ?? /^(?:avoid |vermeide )(.+)$/.exec(s) ?? /^(.+?) vermeiden$/.exec(s);
  if (no) return special(`keine ${no[1]}`);
  // Counted things have to be spelled out, and values need a space.
  const small = /^(?:alle )?(?:zahlen|numbers) (?:bis(?: einschließlich)?|von (?:null|eins) bis|unter|up to|below|under) (\S+?)(?: (?:schreibt man|schreiben wir|werden|müssen|muss man|sind|sollen|sollten|are|must be|should be))? (?:aus|ausgeschrieben|auszuschreiben|ausschreiben|(?:spelled|written) out)(?: werden)?$/.exec(s);
  if (small && count(small[1])) return plan("numeral", [c("digits", "is", false)], { only: [c("value", /unter|below|under/.test(s) ? "<" : "<=", count(small[1])!)] });
  if (/^(?:zwischen (?:einer |der |jeder |jedem |dem )?(?:zahl(?:en)?|zahlenwert(?:en)?|(?:mess)?wert(?:en)?) und (?:ihrer |seiner |der )?(?:maß)?einheit(?:en)? (?:gehört|steht|kommt|ist|muss|soll)(?: immer| stets)? ein leerzeichen(?: stehen| sein| hin)?|(?:zahl(?:enwert)?|wert) und einheit (?:trennt|werden durch|sind durch) ein leerzeichen(?: getrennt)?|vor (?:der|jeder) einheit (?:steht|gehört|kommt) (?:immer )?ein leerzeichen|(?:put |use )?a space between (?:the |a )?(?:number|value) and (?:the |its )?unit)$/.test(s)) return plan("quantity", [c("space_before_unit", "is", true)]);
  let m = /^(?:keine?|no|(?:verwende|benutze|nutze) keine?) (.+?)(?: (?:verwenden|benutzen|nutzen|enthalten|erlaubt|allowed))?$/.exec(s);
  if (m) {
    const sign = SIGNS.find(([, re]) => new RegExp(`^(?:${re.source})$`).test(m![1]));
    if (sign) return plan("sentence", [c("text", "not_contains", sign[0])]);
    const who = person(m[1]);
    if (who) return who;
    const what = COUNTED.find(([, re]) => re.test(m![1]));
    return what ? plan("document", [c(what[0], "=", 0)]) : null;
  }
  m = /^(?:(?:der text|die arbeit|das protokoll) (?:darf|soll|sollte) )?nicht in (?:der )?(.+?form|ersten person)(?: (?:schreiben|geschrieben(?: sein| werden)?|sein|stehen|verfasst(?: sein)?))?$/.exec(s);
  if (m) return person(m[1]);
  m = /^(?:das wort |the word )?[„“"]([^“”"]+)[“”"] (?:darf |soll |may appear )?(höchstens|maximal|mindestens|at most|at least) (\d+|\p{L}+?)(?:-?mal| times)(?: (?:vorkommen|verwenden|benutzen|auftauchen|verwendet werden|vorkommt))?$/u.exec(s);
  if (m && /^\p{L}+$/u.test(m[1]) && count(m[3])) return plan("word", [c("text", "equals", m[1])], { amount: { op: /mind|least/.test(m[2]) ? ">=" : "<=", n: count(m[3])! } });
  m = /^(?:die arbeit (?:braucht|muss|soll|darf) |there must be |es (?:muss|müssen|soll|sollen) )?(höchstens|maximal|mindestens|at most|at least) (\d+|\p{L}+) (.+?)(?: (?:haben|enthalten|geben|verwenden|sein|angeben))?$/u.exec(s);
  if (m && count(m[2])) {
    const what = COUNTED.find(([, re]) => re.test(m![3]));
    if (what) return plan("document", [c(what[0], /mind|least/.test(m[1]) ? ">=" : "<=", count(m[2])!)]);
  }
  m = /^(.+?) (?:muss|müssen|soll|sollen|must|should|steht|stehen|kommt|kommen)(?: come)? (vor|nach|hinter|before|after) (.+?)(?: (?:stehen|kommen|sein))?$/.exec(s);
  if (m) {
    const a = chapterOf(m[1]).s, b = chapterOf(m[3]).s, only = roles(a) as Role[];
    if (only.length === 1 && roles(b).length === 1 && !/ /.test(a + b)) return plan("section", [c(/vor|before/.test(m[2]) ? "comes_before" : "comes_after", "contains", b[0].toUpperCase() + b.slice(1))], { sections: only });
  }
  m = /^(.+?) (?:muss|soll|must|should) (?:das |the )?(erste|letzte|first|last)(?: kapitel| chapter)? (?:sein|be)$/.exec(s) ?? /^(.+?) (?:muss|soll|must|should) (?:be )?(?:the )?(first|last)(?: chapter)?$/.exec(s);
  if (m && roles(chapterOf(m[1]).s).length === 1 && !/ /.test(chapterOf(m[1]).s)) return plan("section", [c(/erst|first/.test(m[2]) ? "position" : "position_from_end", "=", 1)], { sections: roles(chapterOf(m[1]).s) });
  m = /^(unter|über|below|above) (?:jeder|jede|jedes|alle|allen|die|every|each|all) (abbildung(?:en)?|bild(?:er)?|figures?|tabellen?|tables?) (?:muss |müssen |gehört |kommt |steht |soll |there must be |must be |belongs )?(?:eine |a )?(?:beschriftung(?:en)?|bildunterschrift(?:en)?|caption)(?: (?:stehen|sein|kommen))?$/.exec(s);
  if (m) return plan(/^tab/.test(m[2]) ? "table" : "figure", [c("caption_position", "is", /^(?:unter|below)/.test(m[1]) ? "below" : "above")]);
  m = /^(?:die )?(tabellenüberschrift|tabellenbeschriftung|bildunterschrift|abbildungsbeschriftung|bildbeschriftung)(?:en)? (?:muss|müssen|soll|sollen|steht|stehen|gehört|gehören) (?:immer )?(unter|über|oberhalb|unterhalb)(?: (?:die|der|den|dem))? (?:tabellen?|abbildung(?:en)?|bild(?:er|ern|es)?)(?: stehen| sein)?$/.exec(s);
  if (m) return plan(/^tab/.test(m[1]) ? "table" : "figure", [c("caption_position", "is", /^unter/.test(m[2]) ? "below" : "above")]);
  m = /^(?:der )?(?:seiten)?rand (links|rechts|oben|unten)(?: (?:muss|soll))?(?: (mindestens|höchstens|genau))? (\d+(?:[.,]\d+)?) ?cm(?: (?:betragen|sein|breit sein))?$/.exec(s) ?? /^(links|rechts|oben|unten)(?: (?:muss|soll))?(?: (mindestens|höchstens|genau))? (\d+(?:[.,]\d+)?) ?cm (?:seiten)?rand(?: lassen)?$/.exec(s);
  if (m) return plan("document", [c(SIDE[m[1] as "links"], m[2] === "mindestens" ? ">=" : m[2] === "höchstens" ? "<=" : "=", Number(m[3].replace(",", ".")))]);
  // A lone 5.1 without a 5.2. What follows "d. h." may only be that example.
  m = /^(?:einzelne|alleinstehende) (?:unternummern|unterpunkte|unterkapitel|unterabschnitte) (?:dürfen|sollen|sollten) (?:dabei )?nicht (?:vorkommen|auftreten|stehen)(?:, (?:d\. ?h\.|das heißt) wenn es (?:z\. ?b\. |zum beispiel )?(?:ein |einen )?(?:kapitel |abschnitt |punkt )?\d+(?:\.\d+)+ gibt, (?:muss|soll) (?:es )?auch (?:ein |einen )?(?:kapitel |abschnitt |punkt )?\d+(?:\.\d+)+ (?:existieren|geben|vorkommen))?$/.exec(s);
  if (m) return plan("heading", [c("sibling", "is", true)], { only: [c("level", ">", 1)] });
  m = /^(?:nach|between|zwischen) (?:jeder überschrift|zwei überschriften|überschriften) (?:muss|soll) (?:immer )?(?:ein )?text (?:stehen|kommen|folgen)$/.exec(s);
  if (m) return plan("heading", [c("text_follows", "is", true)]);
  return null;
}

export function plainPlan(rule: string): Plan | null {
  let s = bare(rule).toLowerCase().replace(/[.!]+\s*$/, "").replace(/\s+/g, " ").trim();
  let part = "";
  s = s.replace(/(?<!(?:nicht|kein\p{L}*|nie)) (?:zu )?versehen(?: sein| werden)?$/u, "");
  const own = special(s);
  if (own) return own;
  // "Kein Satz länger als 30 Wörter" is "Jeder Satz nicht länger als 30 Wörter".
  s = s.replace(/^(?:keine?|no) (\S+) (?:(?:darf|soll|sollte|may be|should be) )?(?=(?:länger|kürzer|mehr|weniger|longer|shorter|more|fewer) )/, "$1 nicht ");
  s = s.replace(/^bildunterschriften |^abbildungsunterschriften |^tabellenüberschriften /, (x) => (part = /^tab/.test(x) ? "table" : "figure", "beschriftungen "));
  while (/^(?:alle|jede[rsnm]?|die|der|das|sämtliche|all|each|every|the) /.test(s)) s = s.replace(/^\S+ /, "");
  const found = SUBJECT.find(([, re]) => re.exec(s)?.[0].length && !/^\p{L}/u.test(s.slice(re.exec(s)![0].length)));
  if (!found) return null;
  const kind = found[0], must: Condition[] = [], only: Condition[] = part ? [c("of", "is", part)] : [];
  s = s.slice(found[1].exec(s)![0].length).trim();
  const level = /^(?:der )?(?:ersten|1\.|zweiten|2\.|dritten|3\.) (?:ebene|ordnung)/.exec(s);
  if (level && kind === "heading") {
    only.push(c("level", "=", /ersten|1/.test(level[0]) ? 1 : /zweiten|2/.test(level[0]) ? 2 : 3));
    s = s.slice(level[0].length).trim();
  }
  // "nicht kursiv oder fett" forbids both, after "und" it is only clear when the verb comes again.
  let not = false, was = false, joined = "", verb = true;
  while (s) {
    const j = /^(?:, ?(?:und |and |aber |but |sondern )?|und |and |oder |or |sowie |aber |but |sondern )/.exec(s);
    if (j) {
      if (!must.length || joined) return null;
      joined = /oder|or /.test(j[0]) ? "or" : "and";
      was = not;
      not = verb = false;
      if (/sondern/.test(j[0])) verb = true;
      s = s.slice(j[0].length).trim();
      continue;
    }
    const p = PHRASES.map(([re, make]) => ({ m: re.exec(s), make })).find((x) => x.m && !/^[\p{L}\d]/u.test(s.slice(x.m[0].length)));
    if (p) {
      const k = p.make(kind, p.m!);
      if (!k || !Object.hasOwn(KINDS[kind], k.prop) || (must.length && !joined && (not || was))) return null;
      if (joined === "or" && !(was && !not)) return null;
      if (joined === "and" && was && !not && !verb) return null;
      if (joined === "or") not = true;
      const flip = { ">": "<=", "<": ">=", ends_with: "not_ends_with", starts_with: "not_starts_with" }[k.op as string];
      if (not && typeof k.value !== "boolean" && k.op !== "is" && !flip) return null;
      must.push(!not ? k : flip ? { ...k, op: flip as Condition["op"] } : typeof k.value === "boolean" ? { ...k, value: false } : { ...k, op: "is_not" });
      joined = "";
      s = s.slice(p.m![0].length).trim();
      continue;
    }
    const w = /^\S+/.exec(s)![0].replace(/,$/, "");
    if (NOT.test(w)) not = true;
    else if (!FILL.test(w)) return null;
    if (MODAL.test(w)) verb = true;
    s = s.slice(w.length).trim();
  }
  return joined || !must.length ? null : sanitizePlan({ kind, sections: [], only, must, some: false });
}


/** A rule from memory or a shared file. What the model once made of it has to stand up to the guards of today. */
export function kept(text: string, x: unknown, ai: boolean): { plan?: Answer; ai?: true } {
  const plan = sanitizeAnswer(x);
  if (!plan || !ai) return plan ? { plan } : {};
  const now = plainPlan(text);
  if (now) return { plan: now };
  return isPlan(plan) && !stillFits(plan, text) ? {} : { plan, ai: true };
}
