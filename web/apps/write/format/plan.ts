/**
 * A freely written rule becomes a plan: which things it is about and which properties they must have.
 * Plain sentences are read by fixed patterns, all others by the language model of the desktop app. The
 * model never judges a file: it only fills in a plan, people see that plan as a sentence, and fixed code
 * compares it with the facts of the file.
 */
import type { Fact, FactKind, Value } from "./facts";

type Kind = FactKind | "figure_or_table";
export type Role = "abstract" | "introduction" | "theory" | "method" | "results" | "discussion" | "conclusion" | "references" | "appendix";

type Op = "is" | "is_not" | "=" | "<=" | ">=" | "<" | ">" | "contains" | "not_contains" | "equals" | "ends_with" | "not_ends_with" | "not_empty";
export type Condition = { prop: string; op: Op; value: string | number | boolean };
export type Plan = { kind: Kind; sections: Role[]; only: Condition[]; must: Condition[]; some: boolean };
/** What the model may answer: a plan, or that the rule is about something the file does not show. */
export type Answer = Plan | "other";

const B = "bool", N = "num", T = "text";
type Type = typeof B | typeof N | typeof T | string[];
const ALIGN = ["left", "center", "right", "justify"];
const LOOK: Record<string, Type> = { align: ALIGN, italic: B, bold: B, font: T, size: N };
const CAPTIONED: Record<string, Type> = { align: ALIGN, caption: T, caption_position: ["above", "below", "none"], numbered: B, listed: B, mentioned: B };
const KINDS: Record<Kind, Record<string, Type>> = {
  formula: { ...LOOK, numbered: B, listed: B, mentioned: B },
  figure: CAPTIONED, table: CAPTIONED,
  heading: { ...LOOK, level: N, new_page: B, numbered: B, text: T, words: N },
  paragraph: { ...LOOK, line_spacing: N, words: N, sentences: N, text: T },
  figure_or_table: CAPTIONED,
  sentence: { words: N, has_citation: B, has_number: B, text: T },
  quantity: { unit: T, space_before_unit: B, decimal_sign: [",", ".", "none"], uncertainty: B },
  reference: { cited: B, year: N, text: T },
  abbreviation: { listed: B, explained: B },
  section: { title: T, numbered: B, new_page: B, words: N, paragraphs: N, text: T },
  document: { words: N, count_figure: N, count_table: N, count_formula: N, count_reference: N, text: T },
};
const OPS: Record<string, Op[]> = { [B]: ["is"], [N]: ["=", "<=", ">=", "<", ">"], [T]: ["contains", "not_contains", "equals", "ends_with", "not_ends_with", "not_empty"] };
const opsOf = (t: Type) => (Array.isArray(t) ? (["is", "is_not"] as Op[]) : OPS[t]);

const TITLES: [Role, RegExp][] = [
  ["abstract", /zusammenfassung|abstract|kurzfassung|summary/i], ["introduction", /einleitung|einführung|zielsetzung|aufgabenstellung|introduction/i], ["theory", /theor|grundlagen|hintergrund|background/i],
  ["method", /durchführung|method|material|experiment|versuchs/i], ["results", /ergebnis|auswertung|resultat|results/i], ["discussion", /diskussion|fehler|discussion/i],
  ["conclusion", /fazit|schluss|ausblick|conclusion|outlook/i], ["references", /literatur|quellen|references|bibliograph/i], ["appendix", /anhang|appendix/i],
];
const ROLES = TITLES.map(([r]) => r);
/** "Ergebnisse und Diskussion" is both. */
export const roles = (title: string): Role[] => TITLES.filter(([, re]) => re.test(title)).map(([r]) => r);

/** Plans come from the model, from files people share and from the memory of the browser: all are checked. */
export function sanitizePlan(raw: unknown): Plan | null {
  const p = raw as Partial<Plan> | null;
  if (!p || typeof p !== "object" || !Object.hasOwn(KINDS, String(p.kind))) return null;
  const kind = p.kind as Kind;
  const conditions = (x: unknown) => (Array.isArray(x) ? x : []).slice(0, 5).flatMap((c: Partial<Condition> | null): Condition[] => {
    const prop = String(c?.prop);
    if (!c || !Object.hasOwn(KINDS[kind], prop)) return [];
    const t = KINDS[kind][prop], v = c.value;
    if (!opsOf(t).includes(c.op as Op)) return [];
    if (Array.isArray(t) ? !t.includes(v as string) : t === B ? typeof v !== "boolean" : t === N ? typeof v !== "number" || !Number.isFinite(v) : typeof v !== "string" || v.length > 80 || (!v.trim() && c.op !== "not_empty")) return [];
    return [{ prop, op: c.op as Op, value: v as Condition["value"] }];
  });
  const only = conditions(p.only), must = conditions(p.must);
  // A condition that got lost would turn the rule into another one.
  if (!must.length || only.length !== (p.only?.length ?? 0) || must.length !== p.must?.length) return null;
  return { kind, only, must, some: p.some === true, sections: [...new Set((Array.isArray(p.sections) ? p.sections : []).filter((r) => ROLES.includes(r)))].slice(0, 3) };
}

/* ---- What the model is asked. German names, because small models then copy the words of the rule. ---- */

const GER: Record<string, string> = {
  align: "ausrichtung", italic: "kursiv", bold: "fett", font: "schriftart", size: "schriftgroesse", numbered: "nummeriert", listed: "im_verzeichnis", mentioned: "im_text_erwaehnt", caption: "beschriftung", caption_position: "beschriftung_position",
  level: "ebene", new_page: "neue_seite", text: "wortlaut", words: "woerter", line_spacing: "zeilenabstand", sentences: "saetze", has_citation: "hat_quelle", has_number: "hat_zahl", unit: "einheit", space_before_unit: "leerzeichen_vor_einheit",
  decimal_sign: "dezimalzeichen", uncertainty: "messunsicherheit", cited: "im_text_zitiert", year: "jahr", explained: "erklaert", title: "titel", paragraphs: "absaetze",
  count_figure: "anzahl_abbildungen", count_table: "anzahl_tabellen", count_formula: "anzahl_formeln", count_reference: "anzahl_quellen",
  formula: "formel", figure: "abbildung", table: "tabelle", figure_or_table: "abbildung_oder_tabelle", heading: "ueberschrift", paragraph: "absatz", sentence: "satz", quantity: "zahl_mit_einheit", reference: "quelle", abbreviation: "abkuerzung", section: "kapitel", document: "arbeit",
  left: "links", center: "zentriert", right: "rechts", justify: "blocksatz", above: "oben", below: "unten", none: "keine",
  abstract: "zusammenfassung", introduction: "einleitung", theory: "theorie", method: "durchfuehrung", results: "ergebnisse", discussion: "diskussion", conclusion: "fazit", references: "literatur", appendix: "anhang",
};
const BACK = Object.fromEntries(Object.entries(GER).map(([k, v]) => [v, k]));
const ger = (x: string) => GER[x] ?? x;

/**
 * The only shapes an answer can have, as a grammar for llama.cpp. Without spaces and line breaks the
 * answer is half as long as with a JSON schema, and so there in half the time.
 */
const lit = (x: string) => JSON.stringify(x);
const any = (list: string[]) => `(${list.join(" | ")})`;
const quoted = (list: string[]) => any(list.map((x) => lit(JSON.stringify(x))));
export const GRAMMAR = [
  `root ::= ${lit('{"gedanke":"')} idea ${lit('","check":')} (${lit('"facts","kind":')} ${any(Object.keys(KINDS).map((k) => `k-${k.replace(/_/g, "-")}`))} | ${quoted(["content", "impossible"])} "}")`,
  `idea ::= [^"\\\\\\n]{1,90}`,
  `text ::= "\\"" [^"\\\\\\n]{0,60} "\\""`,
  `number ::= "-"? [0-9]{1,6} ("." [0-9]{1,2})?`,
  `yes ::= "true" | "false"`,
  `chapter ::= ${quoted(ROLES.map(ger))}`,
  `chapters ::= "[" (chapter ("," chapter){0,2})? "]"`,
  ...(Object.keys(KINDS) as Kind[]).flatMap((k) => {
    const n = k.replace(/_/g, "-");
    return [
      `k-${n} ::= ${lit(`${JSON.stringify(ger(k))},"sections":`)} chapters ${lit(',"only_if":[')} (c-${n} ("," c-${n})?)? ${lit('],"must":[')} c-${n} ("," c-${n}){0,3} ${lit('],"how_many":')} ${quoted(["each", "at_least_one"])} "}"`,
      `c-${n} ::= ${Object.entries(KINDS[k]).map(([p, t]) => `${lit(`{"prop":${JSON.stringify(ger(p))},"op":`)} ${quoted(opsOf(t))} ${lit(',"value":')} ${Array.isArray(t) ? quoted(t.map(ger)) : t === B ? "yes" : t === N ? "number" : "text"} "}"`).join(" | ")}`,
    ];
  }),
].join("\n");

const c = (prop: string, op: Op, value: Condition["value"]): Condition => ({ prop, op, value });
const example = (rule: string, gedanke: string, plan: { kind: Kind; sections?: Role[]; only?: Condition[]; must: Condition[]; some?: boolean } | "content" | "impossible") => {
  const cs = (x: Condition[] = []) => x.map((k) => ({ ...k, prop: ger(k.prop), value: typeof k.value === "string" && Array.isArray(KINDS[(plan as Plan).kind][k.prop]) ? ger(k.value) : k.value }));
  return `Regel: ${rule}\n${JSON.stringify(typeof plan === "string" ? { gedanke, check: plan } : { gedanke, check: "facts", kind: ger(plan.kind), sections: (plan.sections ?? []).map(ger), only_if: cs(plan.only), must: cs(plan.must), how_many: plan.some ? "at_least_one" : "each" })}`;
};
export const PROMPT = `Du übersetzt eine Regel für wissenschaftliche Arbeiten in einen Prüfplan als JSON. Du prüfst nichts selbst. Schreibe zuerst in "gedanke" ganz kurz, woran man die Regel erkennt.

"facts": Die Regel betrifft Form, Aufbau, Zahlen oder Zählbares. Das Programm kennt diese Eigenschaften:
${(Object.keys(KINDS) as Kind[]).map((k) => `${ger(k)}: ${Object.entries(KINDS[k]).map(([p, t]) => ger(p) + (Array.isArray(t) ? `(${t.map(ger).join("|")})` : "")).join(", ")}`).join("\n")}
im_verzeichnis = steht im Formel-, Abbildungs-, Tabellen- oder Abkürzungsverzeichnis. im_text_erwaehnt = im Text wird darauf verwiesen. erklaert = beim ersten Mal ausgeschrieben oder erläutert. im_text_zitiert = die Quelle aus dem Literaturverzeichnis kommt im Text vor. beschriftung = Wortlaut der Bildunterschrift oder Tabellenüberschrift. absatz = Fließtext. ebene = Gliederungsebene, 1 ist ein Hauptkapitel. jahr = Erscheinungsjahr.
"must" ist der erlaubte Zustand, nicht der Fehler. Verlangt die Regel mehreres, nimm für jede Forderung einen eigenen Eintrag in "must". "only_if" schränkt ein, für welche Elemente die Regel gilt. "sections" nur füllen, wenn die Regel ein Kapitel nennt, sonst [].
Mehrere erlaubte Wörter trennst du mit |. Nennt die Regel nur eine bestimmte Einheit oder Ebene, setze only_if.
how_many ist fast immer "each". "at_least_one" nur, wenn es etwas mindestens einmal geben muss.
"content": Man muss den Text lesen und verstehen, um die Regel zu prüfen: Stil, Sinn, Erklärungen, Begründungen, Vollständigkeit.
"impossible": Weder die Eigenschaften noch der Text können das zeigen (Unterschrift, Druck, Abgabe, Herkunft), oder die nötige Eigenschaft fehlt oben (Farben, Dateiname, Linien).

Beispiele:
${[
  example("Tabellen müssen linksbündig stehen", "Ausrichtung jeder Tabelle", { kind: "table", must: [c("align", "is", "left")] }),
  example("Überschriften der ersten Ebene fett und in 16 pt", "Ebene 1: fett und Schriftgröße 16", { kind: "heading", only: [c("level", "=", 1)], must: [c("bold", "is", true), c("size", "=", 16)] }),
  example("Es muss einen Anhang geben", "Ein Kapitel mit diesem Titel muss es geben", { kind: "section", must: [c("title", "contains", "Anhang")], some: true }),
  example("Die Arbeit braucht mindestens 3 Tabellen", "Anzahl der Tabellen in der Arbeit", { kind: "document", must: [c("count_table", ">=", 3)] }),
  example("Temperaturen nur in K angeben, nicht in °C", "Einheit jeder Zahl, °C ist verboten", { kind: "quantity", must: [c("unit", "not_contains", "°C")] }),
  example("Die Einleitung darf höchstens 400 Wörter haben", "Wörter im Kapitel Einleitung", { kind: "section", sections: ["introduction"], must: [c("words", "<=", 400)] }),
  example("Alle Abbildungen und Tabellen müssen nummeriert und im Text erwähnt sein", "Jede Abbildung und Tabelle: Nummer und Verweis im Text", { kind: "figure_or_table", must: [c("numbered", "is", true), c("mentioned", "is", true)] }),
  example("Massen in g nur mit Fehlerangabe", "Einheit g: Messunsicherheit muss dabeistehen", { kind: "quantity", only: [c("unit", "equals", "g")], must: [c("uncertainty", "is", true)] }),
  example("Unterkapitel dürfen nicht auf einer neuen Seite anfangen", "Ab Ebene 2: keine neue Seite", { kind: "heading", only: [c("level", ">=", 2)], must: [c("new_page", "is", false)] }),
  example("Die Gliederung soll nicht tiefer als vier Ebenen gehen", "Ebene jeder Überschrift höchstens 4", { kind: "heading", must: [c("level", "<=", 4)] }),
  example("In der Theorie muss die Reaktionsgleichung erklärt werden", "Erklärung: dafür muss man den Text verstehen", "content"),
  example("Keine Übertreibungen", "Stil: dafür muss man den Text verstehen", "content"),
  example("Das Deckblatt muss auf dickem Papier gedruckt sein", "Papier sieht man der Datei nicht an", "impossible"),
].join("\n\n")}`;

/** Things a rule may ask for that no property covers. The model likes to pick the nearest one instead. */
const BEYOND = /farb(?!stoff)|(?<!\p{L})(?:blaue?|rote?|grüne?|schwarze?|graue?|bunte?)[nrsm]?(?!\p{L})|colou?r|achse|\baxis|\baxes|dpi\b|auflösung|dateiname|file ?name|\.docx|\.pdf|rahmen(?!bedingung)|\bborder|(?:senk|waag|hori|verti)\p{L}* (?:linie|strich|line)|einzug|eingerückt|leerzeile|(?<!zeilen)abst(?:a|ä)nd(?!.*(?:einheit|zeile))|unterstrichen|underlined|ausgeglichen|unterschrieben|ausgedruckt|gebunden/iu;
/** Words without which a rule cannot be about this property. */
const EVIDENCE: Record<string, RegExp> = {
  align: /zentr|mitt|bündig|block|links|rechts|cent|left|right|justif/i, italic: /kursiv|schräg|ital/i, bold: /fett|bold/i, numbered: /num|nr\.|zahl/i, listed: /verzeichnis|liste?\b/i,
  mentioned: /text|verw(?:ie|ei)s|erwähn|bezug|bezieh|hinweis|hingewiesen|genannt|refer|mention/i, caption: /schrift|titel|legende|caption|title|legend/i, caption_position: /schrift|titel|legende|caption|title|legend/i,
  level: /ebene|kapitel|gliederung|ordnung|überschrift|abschnitt|level|heading|chapter|section/i, new_page: /seite|page/i, line_spacing: /zeile|line|spac/i, words: /w(?:o|ö)rt|word|lang|läng|kurz|long|short/i, sentences: /s(?:a|ä)tz|sentence/i, paragraphs: /abs(?:a|ä)tz|paragraph/i,
  has_citation: /quell|beleg|zit|litera|cit|source|refer/i, cited: /zit|text|verwend|cit|used/i, has_number: /zahl|ziffer|wert|number|digit|value/i, space_before_unit: /leer|abstand|space/i, decimal_sign: /komma|punkt|dezimal|comma|point|decimal/i,
  uncertainty: /fehler|unsicher|abweich|±|uncert|error/i, explained: /erkl|schreib|schrieb|defin|erläut|einge|einführ|expla|spell|introd/i,
};
/** Does everything in the plan come from the rule? A number or a name that is not in it was made up. */
function comesFrom(p: Plan, rule: string): boolean {
  if (BEYOND.test(rule)) return false;
  const low = rule.toLowerCase();
  const said = new Set([...low.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(",", "."))).concat([...low.matchAll(/\p{L}+/gu)].flatMap((m) => NUMBERS[m[0]] ?? [])));
  if (/anderthalb|eineinhalb/.test(low)) said.add(1.5);
  if (/doppelt|zweizeilig|double|zweite|second/.test(low)) said.add(2);
  if (/dritte|third/.test(low)) said.add(3);
  return [...p.only, ...p.must].every((k) => {
    if (EVIDENCE[k.prop] && !EVIDENCE[k.prop].test(rule)) return false;
    if (typeof k.value === "number") return k.value <= 1 || (k.prop === "level" && k.value <= 3 && /haupt|unter|main|sub/i.test(rule)) || [k.value, k.value - 1, k.value + 1].some((n) => said.has(n)) || said.size === 0 && /ein|zwei|a\b/i.test(rule) && k.value === 2;
    // "Every source needs a place" does not mean that the word "place" has to be there.
    if ((k.prop === "text" || k.prop === "caption") && k.op !== "not_empty" && /\p{L}{2}/u.test(String(k.value)) && !/["'„“”‚‘’»«]|(?<!\p{L})(?:wort|wörter|worte|begriff|ausdruck|ausdrücke|formulierung|wie|words?|terms?|phrases?|like)(?!\p{L})/iu.test(rule)) return false;
    if (KINDS[p.kind][k.prop] === T && k.op !== "not_empty") return String(k.value).toLowerCase().split("|").every((x) => low.includes(x.trim().slice(0, Math.max(3, x.trim().length - 2))) || /^[.!?:;]$/.test(x.trim()));
    return true;
  });
}

/** The answer of the model as a plan. Null: the answer made no sense. */
export function readAnswer(raw: string, rule: string): Answer | null {
  try {
    const p = JSON.parse(raw);
    if (p.check === "content" || p.check === "impossible") return "other";
    const kind = BACK[p.kind] ?? p.kind;
    const cs = (x: Condition[]) => x.map((k) => {
      const prop = BACK[k.prop] ?? k.prop;
      return { ...k, prop, value: typeof k.value === "string" && Array.isArray(KINDS[kind as Kind]?.[prop]) ? BACK[k.value] ?? k.value : k.value };
    });
    // A chapter "Sicherheit" may also be called "7 Sicherheitshinweise".
    const must = cs(p.must).map((k) => (k.prop === "title" && k.op === "equals" ? { ...k, op: "contains" as const } : k));
    // "a chapter A or B": the model asks for both names in one title
    const names = must.filter((k) => k.prop === "title" && k.op === "contains");
    if (names.length > 1 && names.length === must.length && /oder|\bor\b|\//i.test(rule)) must.splice(0, must.length, { ...names[0], value: names.map((k) => k.value).join("|") });
    // "between 1 and 25 words" says no more than "at most 25 words"
    const plan = sanitizePlan({ kind, sections: p.sections.map((r: string) => BACK[r] ?? r), only: cs(p.only_if), must: must.filter((k, i) => must.length < 2 || !(k.op === ">=" && Number(k.value) <= 1 || k.op === ">" && k.value === 0) || !must.some((o, j) => j !== i && o.prop === k.prop)), some: p.how_many === "at_least_one" });
    return plan && comesFrom(plan, rule) ? plan : "other";
  } catch {
    return null;
  }
}

/* ---- Plain sentences, read without a model. Every word must be understood, otherwise there is no plan. ---- */

const NUMBERS: Record<string, number> = { ein: 1, eine: 1, einen: 1, eins: 1, one: 1, zwei: 2, two: 2, drei: 3, three: 3, vier: 4, four: 4, fünf: 5, five: 5, sechs: 6, six: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, ten: 10, zwölf: 12, fünfzehn: 15, zwanzig: 20, twenty: 20, dreißig: 30, thirty: 30, vierzig: 40, fünfzig: 50, fifty: 50, hundert: 100, hundred: 100, zweihundert: 200, tausend: 1000, thousand: 1000 };
const SUBJECT: [Kind, RegExp][] = [
  ["figure_or_table", /^(?:(?:abbildungen|figures) (?:und|and) (?:tabellen|tables)|(?:tabellen|tables) (?:und|and) (?:abbildungen|figures))/],
  ["formula", /^(?:formeln?|gleichung(?:en)?|formulas?|equations?)/], ["figure", /^(?:abbildung(?:en)?|bild(?:er)?|grafiken?|figures?)/], ["table", /^(?:tabellen?|tables?)/],
  ["heading", /^(?:überschrift(?:en)?|headings?)/], ["sentence", /^(?:satz|sätze|sentences?)/], ["paragraph", /^(?:absatz|absätze|paragraphs?)/], ["abbreviation", /^(?:abkürzung(?:en)?|abbreviations?)/],
];
const NOT = /^(?:nicht|kein(?:e[nmrs]?)?|nie(?:mals)?|not|never)$/;
const FILL = /^(?:alle|jede[rsnm]?|die|der|das|den|sämtliche|all|each|every|the|müssen|muss|sollen|soll|sollten|sollte|dürfen|darf|sind|ist|sein|werden|wird|haben|hat|stehen|steht|must|should|may|be|are|is|have|has|immer|stets|auch|always|also|bitte)$/;
const MODAL = /^(?:müssen|muss|sollen|soll|sollten|sollte|sind|ist|must|should|are|is|werden|wird|haben|stehen)$/;
const PHRASES: [RegExp, (kind: Kind, m: RegExpExecArray) => Condition | null][] = [
  [/^(?:zentriert|mittig|cent(?:er|re)d)/, () => c("align", "is", "center")],
  [/^(?:linksbündig|left[- ]aligned)/, () => c("align", "is", "left")],
  [/^(?:rechtsbündig|right[- ]aligned)/, () => c("align", "is", "right")],
  [/^(?:(?:im )?blocksatz|justified)/, () => c("align", "is", "justify")],
  [/^(?:kursiv(?: geschrieben| gesetzt| gedruckt)?|(?:in )?italics?)/, () => c("italic", "is", true)],
  [/^(?:fett(?:gedruckt| gedruckt| geschrieben| gesetzt)?|(?:in )?bold)/, () => c("bold", "is", true)],
  [/^(?:durch|fortlaufend )?(?:nummeriert|numbered)/, () => c("numbered", "is", true)],
  [/^(?:im|in das|ins|in einem|in the|in a) (formel|gleichungs|abbildungs|tabellen|abkürzungs)?(?:verzeichnis|list of (?:formulas|equations|figures|tables|abbreviations))(?: (?:aufgeführt|aufgelistet|enthalten|eingetragen|genannt|auftauchen|vorkommen|erscheinen|aufgenommen|listed))?/, (k, m) => (!m[1] || { formel: "formula", gleichungs: "formula", abbildungs: "figure", tabellen: "table", abkürzungs: "abbreviation" }[m[1]] === k ? c("listed", "is", true) : null)],
  [/^(?:im text (?:erwähnt|genannt|referenziert)|(?:mentioned|referred to) in the text)/, () => c("mentioned", "is", true)],
  [/^auf (?:einer )?neuen seite (?:beginnen|anfangen|starten|stehen)/, () => c("new_page", "is", true)],
  [/^(?:(?:eine )?(?:beschriftung|bildunterschrift|tabellenüberschrift)|a caption)/, () => c("caption", "not_empty", "")],
  [/^(höchstens|maximal|mindestens|at most|at least) (\d+|\p{L}+) (?:wörter|worte|words)(?: lang| long)?/u, (_, m) => (count(m[2]) ? c("words", /mind|least/.test(m[1]) ? ">=" : "<=", count(m[2])!) : null)],
  [/^(?:erklärt|ausgeschrieben|explained)/, (k) => (k === "abbreviation" ? c("explained", "is", true) : null)],
];
const count = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUMBERS[s]);

export function plainPlan(rule: string): Plan | null {
  let s = rule.toLowerCase().replace(/[.!]+\s*$/, "").replace(/\s+/g, " ").trim();
  while (/^(?:alle|jede[rsnm]?|die|der|das|sämtliche|all|each|every|the) /.test(s)) s = s.replace(/^\S+ /, "");
  const found = SUBJECT.find(([, re]) => re.exec(s)?.[0].length && !/^\p{L}/u.test(s.slice(re.exec(s)![0].length)));
  if (!found) return null;
  const kind = found[0], must: Condition[] = [], only: Condition[] = [];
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
      if (!k || !Object.hasOwn(KINDS[kind], k.prop) || (must.length && !joined)) return null;
      if (joined === "or" && !(was && !not)) return null;
      if (joined === "and" && was && !not && !verb) return null;
      if (joined === "or") not = true;
      if (not && typeof k.value !== "boolean" && k.op !== "is") return null;
      must.push(!not ? k : typeof k.value === "boolean" ? { ...k, value: false } : { ...k, op: "is_not" });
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

/* ---- The plan as a sentence. This is what people see and judge, so it is made from the plan alone. ---- */

type Lang = "de" | "en";
const NAMES: Record<Lang, Record<Kind, [every: string, pronoun: string, some: string, many: string]>> = {
  de: {
    formula: ["jede Formel", "sie", "eine Formel", "Formeln"], figure: ["jede Abbildung", "sie", "eine Abbildung", "Abbildungen"], table: ["jede Tabelle", "sie", "eine Tabelle", "Tabellen"], figure_or_table: ["jede Abbildung und Tabelle", "sie", "eine Abbildung oder Tabelle", "Abbildungen oder Tabellen"],
    heading: ["jede Überschrift", "sie", "eine Überschrift", "Überschriften"], paragraph: ["jeder Absatz", "er", "ein Absatz", "Absätze"], sentence: ["jeder Satz", "er", "ein Satz", "Sätze"], quantity: ["jede Zahl mit Einheit", "sie", "eine Zahl mit Einheit", "Zahlen mit Einheit"],
    reference: ["jede Quelle im Literaturverzeichnis", "sie", "eine Quelle", "Quellen im Literaturverzeichnis"], abbreviation: ["jede Abkürzung", "sie", "eine Abkürzung", "Abkürzungen"], section: ["jedes Kapitel", "es", "ein Kapitel", "Kapitel"], document: ["die ganze Arbeit", "sie", "die ganze Arbeit", "Text"],
  },
  en: {
    formula: ["every formula", "it", "a formula", "formulas"], figure: ["every figure", "it", "a figure", "figures"], table: ["every table", "it", "a table", "tables"], figure_or_table: ["every figure and table", "it", "a figure or table", "figures or tables"],
    heading: ["every heading", "it", "a heading", "headings"], paragraph: ["every paragraph", "it", "a paragraph", "paragraphs"], sentence: ["every sentence", "it", "a sentence", "sentences"], quantity: ["every number with a unit", "it", "a number with a unit", "numbers with a unit"],
    reference: ["every source in the bibliography", "it", "a source", "sources in the bibliography"], abbreviation: ["every abbreviation", "it", "an abbreviation", "abbreviations"], section: ["every chapter", "it", "a chapter", "chapters"], document: ["the whole paper", "it", "the whole paper", "text"],
  },
};
export const ROLE_NAMES: Record<Lang, Record<Role, string>> = {
  de: { abstract: "Zusammenfassung", introduction: "Einleitung", theory: "Theorie", method: "Durchführung", results: "Ergebnisse", discussion: "Diskussion", conclusion: "Fazit", references: "Literaturverzeichnis", appendix: "Anhang" },
  en: { abstract: "Abstract", introduction: "Introduction", theory: "Theory", method: "Methods", results: "Results", discussion: "Discussion", conclusion: "Conclusion", references: "References", appendix: "Appendix" },
};
const LISTS: Record<Lang, Partial<Record<Kind, string>>> = {
  de: { formula: "Formelverzeichnis", figure: "Abbildungsverzeichnis", table: "Tabellenverzeichnis", figure_or_table: "Abbildungs- oder Tabellenverzeichnis", abbreviation: "Abkürzungsverzeichnis" },
  en: { formula: "list of formulas", figure: "list of figures", table: "list of tables", figure_or_table: "list of figures or tables", abbreviation: "list of abbreviations" },
};
const COUNTED: Record<Lang, Record<string, [one: string, many: string]>> = {
  de: { words: ["Wort", "Wörter"], sentences: ["Satz", "Sätze"], paragraphs: ["Absatz", "Absätze"], count_figure: ["Abbildung", "Abbildungen"], count_table: ["Tabelle", "Tabellen"], count_formula: ["Formel", "Formeln"], count_reference: ["Quelle", "Quellen"] },
  en: { words: ["word", "words"], sentences: ["sentence", "sentences"], paragraphs: ["paragraph", "paragraphs"], count_figure: ["figure", "figures"], count_table: ["table", "tables"], count_formula: ["formula", "formulas"], count_reference: ["source", "sources"] },
};

/** Verb and rest apart: "ist zentriert", but "wenn sie zentriert ist". */
function phrase(kind: Kind, k: Condition, lang: Lang): [verb: string, rest: string] {
  const de = lang === "de", v = k.value;
  const yes = (k.op !== "is_not") === (v !== false);
  const no = yes ? "" : de ? "nicht " : "not ";
  const num = String(v).replace(".", de ? "," : ".");
  const words = String(v).split("|").map((x) => `„${x.trim()}“`).join(de ? " oder " : " or ").replace(/„([^“]*)“/g, de ? "„$1“" : "“$1”");
  const size = { "=": de ? "genau" : "exactly", "<=": de ? "höchstens" : "at most", ">=": de ? "mindestens" : "at least", "<": de ? "weniger als" : "fewer than", ">": de ? "mehr als" : "more than" }[k.op as string] ?? "";
  const quoted = (what: string, start: string): [string, string] => ({
    contains: [de ? "enthält" : "contains", `${what}${words}`], not_contains: [de ? "enthält" : "contains", de ? `${what}nicht ${words}` : `${what}no ${words}`],
    equals: [de ? "lautet" : "reads", `${start}${words}`], ends_with: [de ? "endet" : "ends", `${start}${de ? "mit" : "with"} ${words}`], not_ends_with: [de ? "endet" : "ends", `${start}${de ? "nicht mit" : "not with"} ${words}`],
    not_empty: [de ? "ist" : "is", `${start}${de ? "vorhanden" : "present"}`],
  }[k.op as string] as [string, string]);
  switch (k.prop) {
    case "align":
      return v === "justify" ? [de ? "steht" : "is", de ? `${no}im Blocksatz` : `${no}justified`] : [de ? "steht" : "is", no + { left: de ? "linksbündig" : "aligned left", center: de ? "zentriert" : "centred", right: de ? "rechtsbündig" : "aligned right" }[v as string]];
    case "italic": return [de ? "ist" : "is", `${no}${de ? "kursiv" : "italic"}`];
    case "bold": return [de ? "ist" : "is", `${no}${de ? "fett" : "bold"}`];
    case "font": return [de ? "hat" : "has", `${de ? (k.op === "not_contains" ? "nicht die Schrift " : "die Schrift ") : k.op === "not_contains" ? "not the font " : "the font "}${words}`];
    case "size": return [de ? "hat" : "has", `${size} ${num} pt`];
    case "line_spacing": return [de ? "hat" : "has", de ? `${size} den Zeilenabstand ${num}` : `line spacing of ${size} ${num}`];
    case "numbered": return [de ? "ist" : "is", `${no}${de ? "nummeriert" : "numbered"}`];
    case "listed": return [de ? "steht" : "is", de ? `${no}im ${LISTS.de[kind] ?? "Verzeichnis"}` : `${no}in the ${LISTS.en[kind] ?? "list"}`];
    case "mentioned": return [de ? "wird" : "is", de ? `im Text ${no}erwähnt` : `${no}mentioned in the text`];
    case "cited": return [de ? "wird" : "is", de ? `im Text ${no}zitiert` : `${no}cited in the text`];
    case "explained": return [de ? "wird" : "is", de ? `${no}erklärt` : `${no}explained`];
    case "caption_position": return v === "none" ? [de ? "hat" : "has", (k.op === "is_not") ? (de ? "eine Beschriftung" : "a caption") : de ? "keine Beschriftung" : "no caption"] : [de ? "hat" : "has", de ? `die Beschriftung ${no}${v === "above" ? "darüber" : "darunter"}` : `the caption ${no}${v === "above" ? "above" : "below"}`];
    case "caption": return k.op === "not_empty" ? [de ? "hat" : "has", de ? "eine Beschriftung" : "a caption"] : quoted(de ? "in der Beschriftung " : "in the caption ", de ? "in der Beschriftung " : "in the caption ");
    case "title": return quoted(de ? "im Titel " : "in the title ", "");
    case "level": return [de ? "hat" : "has", de ? `${size === "genau" ? "" : `${size} `}Ebene ${num}` : `${size === "exactly" ? "" : `${size} `}level ${num}`];
    case "new_page": return [de ? "beginnt" : "starts", de ? `${no}auf einer neuen Seite` : `${no}on a new page`];
    case "has_citation": return [de ? "hat" : "has", yes ? (de ? "eine Quellenangabe" : "a citation") : de ? "keine Quellenangabe" : "no citation"];
    case "has_number": return [de ? "enthält" : "contains", yes ? (de ? "eine Zahl" : "a number") : de ? "keine Zahl" : "no number"];
    case "unit": return k.op === "not_empty" ? [de ? "hat" : "has", de ? "eine Einheit" : "a unit"] : [de ? "hat" : "has", `${/^not/.test(k.op) ? (de ? "nicht die Einheit " : "not the unit ") : de ? "die Einheit " : "the unit "}${words}`];
    case "space_before_unit": return [de ? "hat" : "has", yes ? (de ? "ein Leerzeichen vor der Einheit" : "a space before the unit") : de ? "kein Leerzeichen vor der Einheit" : "no space before the unit"];
    case "decimal_sign": return v === "none" ? [de ? "hat" : "has", de ? (yes ? "keine Nachkommastellen" : "Nachkommastellen") : yes ? "no decimals" : "decimals"] : [de ? "hat" : "has", (de ? `${yes ? "ein" : "kein"} Dezimal${v === "," ? "komma" : "punkt"}` : `${yes ? "a" : "no"} decimal ${v === "," ? "comma" : "point"}`)];
    case "uncertainty": return [de ? "hat" : "has", yes ? (de ? "eine Messunsicherheit (±)" : "an uncertainty (±)") : de ? "keine Messunsicherheit (±)" : "no uncertainty (±)"];
    case "year": return [de ? "ist" : "is", de ? `${{ "=": "von", "<=": "von spätestens", ">=": "von frühestens", "<": "von vor", ">": "von nach" }[k.op as string]} ${num}` : `from ${{ "=": "", "<=": "at the latest", ">=": "at the earliest", "<": "before", ">": "after" }[k.op as string]} ${num}`.replace("  ", " ")];
    case "text": return quoted("", "");
  }
  const w = COUNTED[lang][k.prop];
  return [de ? "hat" : "has", w ? `${size} ${num} ${v === 1 ? w[0] : w[1]}` : `${size} ${num}`];
}
const join = (a: string[], lang: Lang, or = false) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} ${or ? (lang === "de" ? "oder" : "or") : lang === "de" ? "und" : "and"} ${a.at(-1)}`);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** "Jede Überschrift, wenn sie Ebene 1 hat: ist fett und hat genau 16 pt." */
export function say(p: Plan, lang: Lang): string {
  const de = lang === "de";
  const [every, it, some] = NAMES[lang][p.kind];
  const names = join(p.sections.map((r) => (de ? `„${ROLE_NAMES.de[r]}“` : `“${ROLE_NAMES.en[r]}”`)), lang, true);
  const where = !names || p.kind === "document" ? "" : p.kind === "section" ? ` ${names}` : de ? ` im Kapitel ${names}` : ` in the chapter ${names}`;
  const only = p.only.map((k) => phrase(p.kind, k, lang));
  const when = only.length ? (de ? `, wenn ${it} ${join(only.map(([v, r]) => `${r} ${v}`), lang)}` : `, if it ${join(only.map((x) => x.join(" ")), lang)}`) : "";
  const must = join(p.must.map((k) => phrase(p.kind, k, lang).join(" ")), lang);
  if (p.some) return de ? `Mindestens ${some}${where}${when}: ${must}.` : `At least ${some.replace(/^an? /, "one ")}${where}${when}: ${must}.`;
  return `${cap(p.kind === "section" && where ? (de ? "das Kapitel" : "the chapter") : every)}${where}${when}: ${must}.`;
}

/* ---- The check itself. ---- */

/** True, false, or undefined when the file does not say. */
function holds(f: Fact, k: Condition): boolean | undefined {
  const v = f.props[k.prop];
  if (k.prop === "decimal_sign" && v === undefined) return true; // a whole number has no decimal sign to get wrong
  if (v === undefined || (typeof v === "number" && Number.isNaN(v))) return undefined;
  const w = k.value;
  const one = (x: Value): boolean => {
    if (k.op === "is") return x === w;
    if (k.op === "is_not") return x !== w;
    if (typeof w === "number") return typeof x === "number" && { "=": x === w, "<": x < w, "<=": x <= w, ">": x > w, ">=": x >= w }[k.op as "="];
    // Units mean something else in capitals, all other words do not.
    const same = (s: unknown) => (k.prop === "unit" ? String(s).trim() : String(s).toLowerCase().trim());
    const a = same(x), any = String(w).split("|").map(same).filter(Boolean);
    // "g" is not in "mg", and "ich" is not in "nicht".
    const has = (b: string) => (k.prop === "unit" ? a === b || a.split("/").includes(b) : /^\p{L}{1,4}$/u.test(b) ? new RegExp(`(?<![\\p{L}])${b}(?![\\p{L}])`, "u").test(a) : a.includes(b));
    return { contains: any.some(has), not_contains: !any.some(has), equals: any.includes(a), ends_with: any.some((b) => a.endsWith(b)), not_ends_with: !any.some((b) => a.endsWith(b)), not_empty: !!a }[k.op as "contains"];
  };
  return Array.isArray(v) ? v.every(one) : one(v);
}

/** What the file shows instead: "ist kursiv", "steht linksbündig". */
function instead(f: Fact, k: Condition, lang: Lang): string {
  const v = f.props[k.prop], de = lang === "de";
  const t = KINDS[f.kind][k.prop];
  if (Array.isArray(v)) return `${de ? "gemischt" : "mixed"}: ${v.map((x) => (typeof x === "boolean" ? phrase(f.kind, { ...k, op: "is", value: x }, lang)[1] : String(x).replace(".", de && typeof x === "number" ? "," : "."))).join(", ")}`;
  if (v === undefined || v === "") return k.prop === "caption" ? (de ? "keine Beschriftung" : "no caption") : "";
  if (t === N) return phrase(f.kind, { prop: k.prop, op: "=", value: v }, lang).join(" ").replace(/(?:genau|exactly) /, "");
  if (t === T) return k.prop === "font" || k.prop === "unit" ? String(v) : "";
  return phrase(f.kind, { prop: k.prop, op: "is", value: v }, lang).join(" ");
}

export type Outcome = { state: "ok" | "bad" | "open"; found: string; places: { text: string; where: string; value: string }[]; note?: string };

export function run(p: Plan, facts: Fact[], lang: Lang): Outcome {
  const de = lang === "de", many = NAMES[lang][p.kind][3];
  const inside = (f: Fact) => p.kind === "document" || !p.sections.length || roles(f.where).some((r) => p.sections.includes(r));
  const all = facts.filter((f) => (p.kind === "figure_or_table" ? f.kind === "figure" || f.kind === "table" : f.kind === p.kind));
  const near = all.filter(inside);
  const checks = near.map((f) => ({ f, on: p.only.map((k) => holds(f, k)) }));
  const meant = checks.filter((x) => x.on.every((v) => v === true)).map((x) => x.f);
  const unclear = checks.filter((x) => !x.on.includes(false) && x.on.includes(undefined)).length;
  const open = (found: string): Outcome => ({ state: "open", found, places: [] });

  if (p.some) {
    // A required chapter may also be a chapter within another one.
    const more = p.kind === "section" && p.must.every((k) => k.prop === "title") ? facts.filter((f) => f.kind === "heading").map((f): Fact => ({ ...f, kind: "section", props: { title: f.label } })) : [];
    const hit = [...meant, ...more].find((f) => p.must.every((k) => holds(f, k) === true));
    if (hit) return { state: "ok", found: hit.label ? `${de ? "Gefunden" : "Found"}: ${hit.label.slice(0, 80)}` : "", places: [] };
    if (unclear || meant.some((f) => p.must.every((k) => holds(f, k) !== false))) return open(de ? "In dieser Datei nicht zu erkennen." : "This file does not show it.");
    return { state: "bad", found: de ? "Kommt in der Datei nicht vor." : "Not found in the file.", places: [] };
  }
  if (!meant.length) {
    if (unclear) return open(de ? "In dieser Datei nicht zu erkennen." : "This file does not show it.");
    if (all.length && !near.length) return open(`${de ? "Kein solches Kapitel gefunden" : "No such chapter found"}: ${p.sections.map((r) => ROLE_NAMES[lang][r]).join(", ")}`);
    return open(all.length ? (de ? "Darauf trifft in der Datei nichts zu." : "Nothing in the file matches this.") : de ? `Keine ${many} in der Datei gefunden.`.replace("Keine Text", "Kein Text") : `No ${many} found in the file.`);
  }
  let good = 0, blind = 0;
  const places: Outcome["places"] = [];
  for (const f of meant) {
    const wrong = p.must.filter((k) => holds(f, k) === false);
    if (wrong.length) places.push({ text: f.label || `${NAMES[lang][f.kind][2]}`, where: f.where, value: wrong.map((k) => instead(f, k, lang)).filter(Boolean).join(", ") });
    else if (p.must.some((k) => holds(f, k) === undefined)) blind++;
    else good++;
  }
  blind += unclear;
  const note = blind ? (de ? `Bei ${blind} von ${meant.length + unclear} nicht zu erkennen, bitte selbst nachsehen.` : `Not clear for ${blind} of ${meant.length + unclear}, please look yourself.`) : undefined;
  if (p.kind === "document" || (p.kind === "section" && meant.length === 1)) return places.length ? { state: "bad", found: cap(places[0].value || (de ? "trifft nicht zu" : "not met")), places: [], note } : blind ? open(note!) : { state: "ok", found: "", places: [] };
  if (places.length) return { state: "bad", found: de ? `Bei ${places.length} von ${meant.length} nicht erfüllt` : `Not met for ${places.length} of ${meant.length}`, places, note };
  if (!good) return open(de ? "In dieser Datei nicht zu erkennen." : "This file does not show it.");
  return { state: "ok", found: de ? `${good} geprüft` : `${good} checked`, places: [], note };
}
