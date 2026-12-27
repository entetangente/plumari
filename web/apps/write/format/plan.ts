/**
 * A freely written rule becomes a plan: which things it is about and which properties they must have.
 * Plain sentences are read by fixed patterns, all others by the language model of the desktop app. The
 * model never judges a file: it only fills in a plan, people see that plan as a sentence, and fixed code
 * compares it with the facts of the file.
 */
import { roles, ROLES, wordFacts, type Fact, type FactKind, type Role, type Value } from "./things";
import { bare, isWhy, whyNot, type Why } from "./why";

export type Kind = FactKind | "figure_or_table";

type Op = "is" | "is_not" | "=" | "<=" | ">=" | "<" | ">" | "contains" | "not_contains" | "equals" | "starts_with" | "not_starts_with" | "ends_with" | "not_ends_with" | "not_empty";
export type Condition = { prop: string; op: Op; value: string | number | boolean };
export type Plan = { kind: Kind; sections: Role[]; only: Condition[]; must: Condition[]; some: boolean; /** how many have to be like that, when it is not all of them */ amount?: Amount };
export type Amount = { op: ">=" | "<=" | "="; n: number; percent?: true };
/** What becomes of a rule: a plan, or the reason why there is none. */
export type Answer = Plan | Why;
export const isPlan = (x: Answer | undefined): x is Plan => typeof x === "object";
/** Answers from files people share and from the memory of the browser. */
export const sanitizeAnswer = (x: unknown): Answer | undefined => (isWhy(x) ? x : sanitizePlan(x) ?? undefined);

const B = "bool", N = "num", T = "text";
type Type = typeof B | typeof N | typeof T | string[];
const ALIGN = ["left", "center", "right", "justify"];
const LOOK: Record<string, Type> = { align: ALIGN, italic: B, bold: B, font: T, size: N };
const LETTERS = ["capitals", "initial", "each_word", "lower"];
/** What a whole paragraph can look like, also one that is a heading or a footnote. */
const PARA: Record<string, Type> = { ...LOOK, underlined: B, color: ["black", "gray", "red", "blue", "green", "other"], line_spacing: N, space_before: N, space_after: N, indent_first: N, indent_hanging: N, indent_left: N };
const CAPTIONED: Record<string, Type> = { align: ALIGN, caption: T, caption_position: ["above", "below", "none"], numbered: B, consecutive: B, listed: B, mentioned: B, mentioned_before: B };
export const KINDS: Record<Kind, Record<string, Type>> = {
  formula: { ...LOOK, numbered: B, consecutive: B, listed: B, mentioned: B, mentioned_before: B },
  figure: CAPTIONED, table: CAPTIONED,
  heading: { ...PARA, level: N, new_page: B, numbered: B, letters: LETTERS, text_follows: B, sibling: B, text: T, words: N, chars: N },
  paragraph: { ...PARA, letters: LETTERS, words: N, chars: N, sentences: N, has_citation: B, text: T },
  caption: { ...PARA, of: ["figure", "table"], letters: LETTERS, words: N, chars: N, has_citation: B, text: T },
  footnote: { ...PARA, letters: LETTERS, words: N, chars: N, text: T },
  quote: { ...PARA, words: N, has_citation: B, text: T },
  figure_or_table: CAPTIONED,
  sentence: { words: N, chars: N, has_citation: B, has_number: B, first_person: B, letters: LETTERS, text: T },
  word: { text: T, chars: N, letters: LETTERS },
  numeral: { value: N, digits: B },
  quotation: { words: N, has_citation: B, has_page: B, text: T },
  citation: { style: ["author_year", "number"], has_page: B, listed: B, text: T },
  quantity: { unit: T, space_before_unit: B, decimal_sign: [",", ".", "none"], decimals: N, uncertainty: B },
  reference: { ...PARA, cited: B, year: N, sorted: B, has_doi: B, has_url: B, has_access_date: B, text: T },
  abbreviation: { listed: B, explained: B },
  section: { title: T, numbered: B, new_page: B, words: N, chars: N, paragraphs: N, position: N, position_from_end: N, comes_before: T, comes_after: T, count_heading: N, count_figure: N, count_table: N, count_formula: N, count_citation: N, text: T },
  document: {
    words: N, chars: N, pages: N, margin_top: N, margin_bottom: N, margin_left: N, margin_right: N, a4: B, landscape: B, page_numbers: B, toc: B, hyphenation: B,
    count_section: N, count_heading: N, count_figure: N, count_table: N, count_formula: N, count_reference: N, count_citation: N, count_quotation: N, count_footnote: N, count_abbreviation: N, text: T,
  },
};
const OPS: Record<string, Op[]> = { [B]: ["is"], [N]: ["=", "<=", ">=", "<", ">"], [T]: ["contains", "not_contains", "equals", "starts_with", "not_starts_with", "ends_with", "not_ends_with", "not_empty"] };
const opsOf = (t: Type) => (Array.isArray(t) ? (["is", "is_not"] as Op[]) : OPS[t]);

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
  const a = p.amount as Partial<Amount> | undefined;
  const fine = a && [">=", "<=", "="].includes(a.op as string) && Number.isInteger(a.n) && a.n! >= 0 && a.n! < 1000 && (!a.percent || a.n! <= 100);
  if (a && !fine) return null;
  return { kind, only, must, some: p.some === true, ...(fine && { amount: { op: a.op!, n: a.n!, ...(a.percent && { percent: true as const }) } }), sections: [...new Set((Array.isArray(p.sections) ? p.sections : []).filter((r) => ROLES.includes(r)))].slice(0, 3) };
}

/* ---- What the model is asked. German names, because small models then copy the words of the rule. ---- */

const GER: Record<string, string> = {
  align: "ausrichtung", italic: "kursiv", bold: "fett", font: "schriftart", size: "schriftgroesse", numbered: "nummeriert", listed: "im_verzeichnis", mentioned: "im_text_erwaehnt", caption_position: "beschriftung_position",
  level: "ebene", letters: "schreibweise", capitals: "GROSSBUCHSTABEN", initial: "Anfang_gross", each_word: "jedes_Wort_gross", title: "titel", lower: "kleinbuchstaben", new_page: "neue_seite", text: "wortlaut", words: "woerter", line_spacing: "zeilenabstand", sentences: "saetze", has_citation: "hat_quelle", has_number: "hat_zahl", unit: "einheit", space_before_unit: "leerzeichen_vor_einheit",
  decimal_sign: "dezimalzeichen", uncertainty: "messunsicherheit", cited: "im_text_zitiert", year: "jahr", explained: "erklaert", paragraphs: "absaetze", chars: "zeichen", pages: "seiten",
  underlined: "unterstrichen", color: "farbe", space_before: "abstand_davor_pt", space_after: "abstand_danach_pt", indent_first: "einzug_erste_zeile_cm", indent_hanging: "einzug_haengend_cm", indent_left: "einzug_links_cm",
  consecutive: "fortlaufend", mentioned_before: "vorher_erwaehnt", text_follows: "text_folgt", sibling: "hat_geschwister", first_person: "ich_oder_wir", has_page: "hat_seitenzahl", style: "zitierweise", author_year: "autor_jahr", number: "nummer_in_klammern", of: "gehoert_zu",
  decimals: "nachkommastellen", sorted: "alphabetisch", has_doi: "hat_doi", has_url: "hat_link", has_access_date: "hat_zugriffsdatum", position: "position", position_from_end: "position_von_hinten", comes_before: "steht_vor", comes_after: "steht_nach",
  margin_top: "rand_oben_cm", margin_bottom: "rand_unten_cm", margin_left: "rand_links_cm", margin_right: "rand_rechts_cm", a4: "a4", landscape: "querformat", page_numbers: "seitenzahlen", toc: "inhaltsverzeichnis", hyphenation: "silbentrennung",
  count_section: "anzahl_kapitel", count_heading: "anzahl_ueberschriften", count_citation: "anzahl_zitate", count_quotation: "anzahl_woertliche_zitate", count_footnote: "anzahl_fussnoten", count_abbreviation: "anzahl_abkuerzungen",
  black: "schwarz", gray: "grau", red: "rot", blue: "blau", green: "gruen", other: "andere",
  caption: "beschriftung", footnote: "fussnote", quote: "eingeruecktes_zitat", quotation: "woertliches_zitat", citation: "quellenangabe", word: "wort", numeral: "gezaehlte_zahl", value: "wert", digits: "in_ziffern",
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
  `amount ::= ${lit('"')} ("each" | ("at_least_" | "at_most_" | "exactly_") [0-9]{1,3} "_percent"?) ${lit('"')}`,
  `idea ::= [^"\\\\\\n]{1,90}`,
  `text ::= "\\"" [^"\\\\\\n]{0,60} "\\""`,
  `number ::= "-"? [0-9]{1,6} ("." [0-9]{1,2})?`,
  `yes ::= "true" | "false"`,
  `chapter ::= ${quoted(ROLES.map(ger))}`,
  `chapters ::= "[" (chapter ("," chapter){0,2})? "]"`,
  ...(Object.keys(KINDS) as Kind[]).flatMap((k) => {
    const n = k.replace(/_/g, "-");
    return [
      `k-${n} ::= ${lit(`${JSON.stringify(ger(k))},"sections":`)} chapters ${lit(',"only_if":[')} (c-${n} ("," c-${n})?)? ${lit('],"must":[')} c-${n} ("," c-${n}){0,3} ${lit('],"how_many":')} amount "}"`,
      `c-${n} ::= ${Object.entries(KINDS[k]).map(([p, t]) => `${lit(`{"prop":${JSON.stringify(ger(p))},"op":`)} ${quoted(opsOf(t))} ${lit(',"value":')} ${Array.isArray(t) ? quoted(t.map(ger)) : t === B ? "yes" : t === N ? "number" : "text"} "}"`).join(" | ")}`,
    ];
  }),
].join("\n");

export const c = (prop: string, op: Op, value: Condition["value"]): Condition => ({ prop, op, value });
const example = (rule: string, gedanke: string, plan: { kind: Kind; sections?: Role[]; only?: Condition[]; must: Condition[]; many?: string } | "content" | "impossible") => {
  const cs = (x: Condition[] = []) => x.map((k) => ({ ...k, prop: ger(k.prop), value: typeof k.value === "string" && Array.isArray(KINDS[(plan as Plan).kind][k.prop]) ? ger(k.value) : k.value }));
  return `Regel: ${rule}\n${JSON.stringify(typeof plan === "string" ? { gedanke, check: plan } : { gedanke, check: "facts", kind: ger(plan.kind), sections: (plan.sections ?? []).map(ger), only_if: cs(plan.only), must: cs(plan.must), how_many: plan.many ?? "each" })}`;
};
export const PROMPT = `Du übersetzt eine Regel für wissenschaftliche Arbeiten in einen Prüfplan als JSON. Du prüfst nichts selbst. Schreibe zuerst in "gedanke" ganz kurz, woran man die Regel erkennt.

"facts": Die Regel betrifft Form, Aufbau, Zahlen oder Zählbares. Das Programm kennt diese Eigenschaften:
${(Object.keys(KINDS) as Kind[]).map((k) => `${ger(k)}: ${Object.entries(KINDS[k]).map(([p, t]) => ger(p) + (Array.isArray(t) ? `(${t.map(ger).join("|")})` : "")).join(", ")}`).join("\n")}
im_verzeichnis = steht im Formel-, Abbildungs-, Tabellen- oder Abkürzungsverzeichnis. im_text_erwaehnt = im Text wird darauf verwiesen. erklaert = beim ersten Mal ausgeschrieben oder erläutert. im_text_zitiert = die Quelle aus dem Literaturverzeichnis kommt im Text vor. absatz = Fließtext. ebene = Gliederungsebene, 1 ist ein Hauptkapitel. jahr = Erscheinungsjahr. beschriftung = Text unter Abbildungen oder über Tabellen. quelle = Eintrag im Literaturverzeichnis. quellenangabe = Verweis auf eine Quelle im Text, wie (Müller 2020) oder [3]; im_verzeichnis heißt dort: steht im Literaturverzeichnis. ich_oder_wir = Satz in Ich- oder Wir-Form. steht_vor, steht_nach = Titel eines Kapitels, das danach oder davor kommt. text_folgt = nach der Überschrift kommt Text, nicht gleich die nächste. gezaehlte_zahl = Zahl ohne Einheit wie "3 Messungen"; in_ziffern false heißt ausgeschrieben. hat_geschwister = es gibt eine weitere Überschrift derselben Ebene.
"must" ist der erlaubte Zustand, nicht der Fehler. Verlangt die Regel mehreres, nimm für jede Forderung einen eigenen Eintrag in "must". "only_if" schränkt ein, für welche Elemente die Regel gilt. "sections" nur füllen, wenn die Regel ein Kapitel nennt, sonst [].
Mehrere erlaubte Wörter trennst du mit |. Nennt die Regel nur eine bestimmte Einheit oder Ebene, setze only_if.
how_many ist fast immer "each". Muss es etwas nur einige Male geben oder darf es höchstens so oft vorkommen, dann "at_least_1", "at_most_3", "exactly_2" oder "at_least_50_percent".
"content": Man muss den Text lesen und verstehen, um die Regel zu prüfen: Stil, Sinn, Erklärungen, Begründungen, Vollständigkeit.
"impossible": Weder die Eigenschaften noch der Text können das zeigen (Unterschrift, Druck, Abgabe, Herkunft), oder die nötige Eigenschaft fehlt oben (Dateiname, Linien, Bildinhalt).

Beispiele:
${[
  example("Tabellen müssen linksbündig stehen", "Ausrichtung jeder Tabelle", { kind: "table", must: [c("align", "is", "left")] }),
  example("Überschriften der ersten Ebene fett und in 16 pt", "Ebene 1: fett und Schriftgröße 16", { kind: "heading", only: [c("level", "=", 1)], must: [c("bold", "is", true), c("size", "=", 16)] }),
  example("Es muss einen Anhang geben", "Ein Kapitel mit diesem Titel muss es geben", { kind: "section", must: [c("title", "contains", "Anhang")], many: "at_least_1" }),
  example("Die Arbeit braucht mindestens 3 Tabellen", "Anzahl der Tabellen in der Arbeit", { kind: "document", must: [c("count_table", ">=", 3)] }),
  example("Temperaturen nur in K angeben, nicht in °C", "Einheit jeder Zahl, °C ist verboten", { kind: "quantity", must: [c("unit", "not_contains", "°C")] }),
  example("Die Einleitung darf höchstens 400 Wörter haben", "Wörter im Kapitel Einleitung", { kind: "section", sections: ["introduction"], must: [c("words", "<=", 400)] }),
  example("Alle Abbildungen und Tabellen müssen nummeriert und im Text erwähnt sein", "Jede Abbildung und Tabelle: Nummer und Verweis im Text", { kind: "figure_or_table", must: [c("numbered", "is", true), c("mentioned", "is", true)] }),
  example("Massen in g nur mit Fehlerangabe", "Einheit g: Messunsicherheit muss dabeistehen", { kind: "quantity", only: [c("unit", "equals", "g")], must: [c("uncertainty", "is", true)] }),
  example("Unterkapitel dürfen nicht auf einer neuen Seite anfangen", "Ab Ebene 2: keine neue Seite", { kind: "heading", only: [c("level", ">=", 2)], must: [c("new_page", "is", false)] }),
  example("Die Gliederung soll nicht tiefer als vier Ebenen gehen", "Ebene jeder Überschrift höchstens 4", { kind: "heading", must: [c("level", "<=", 4)] }),
  example("Das Fazit muss vor dem Literaturverzeichnis kommen", "Reihenfolge der Kapitel", { kind: "section", sections: ["conclusion"], must: [c("comes_before", "contains", "Literaturverzeichnis")] }),
  example("Das Wort „sehr“ höchstens fünfmal benutzen", "Wie oft das Wort vorkommt", { kind: "word", must: [c("text", "equals", "sehr")], many: "at_most_5" }),
  example("Die Hälfte der Literatur soll nach 2015 erschienen sein", "Jahr der Quellen, mindestens 50 Prozent", { kind: "reference", must: [c("year", ">", 2015)], many: "at_least_50_percent" }),
  example("Fußnoten enden mit einem Punkt und sind 10 pt groß", "Jede Fußnote: letztes Zeichen und Schriftgröße", { kind: "footnote", must: [c("text", "ends_with", "."), c("size", "=", 10)] }),
  example("Nicht in der Ich-Form schreiben", "Kein Satz mit ich oder wir", { kind: "sentence", must: [c("first_person", "is", false)] }),
  example("Kapiteltitel in Versalien", "Ebene 1: Schreibweise in Großbuchstaben", { kind: "heading", only: [c("level", "=", 1)], must: [c("letters", "is", "capitals")] }),
  example("Links bleibt ein Rand von 4 cm", "Seitenrand links", { kind: "document", must: [c("margin_left", "=", 4)] }),
  example("In der Theorie muss die Reaktionsgleichung erklärt werden", "Erklärung: dafür muss man den Text verstehen", "content"),
  example("Keine Übertreibungen", "Stil: dafür muss man den Text verstehen", "content"),
  example("Das Deckblatt muss auf dickem Papier gedruckt sein", "Papier sieht man der Datei nicht an", "impossible"),
].join("\n\n")}`;

/** Other words for a caption. "Bezeichnung der Achsen" is about something else. */
const NAMED = "(?<!\\p{L})(?:benennung|bezeichnung)(?:en)?(?!\\p{L})(?! (?:der|des|aller|jeder|von)(?!\\p{L}))";
const GAPLESS = /fortlaufend|lückenlos|durchnummeriert|consecutive/iu;
/** "Kein Unterpunkt steht allein, z. B. Abschnitt 3.1 ohne Abschnitt 3.2": chapter numbers of an example are no limits. */
const examples = (rule: string) => (/(?<!\p{L})(?:z\. ?b\.|zum beispiel|beispielsweise|e\. ?g\.|for example)/iu.test(rule) ? rule.replace(/(?<!\p{L})((?:unter)?(?:kapitel|abschnitt|punkt)|(?:sub)?(?:chapter|section)) \d+(?:\.\d+)+(?!\d)/giu, "$1") : rule);
/** Words without which a rule cannot be about this property. */
const EVIDENCE: Record<string, RegExp> = {
  underlined: /unterstr|underlin/i, color: /farb|schwarz|blau|rot|grün|grau|bunt|colou?r|black|blue|red|green|gr[ae]y/i, space_before: /abstand|abständ|space|spacing|pt/i, space_after: /abstand|abständ|space|spacing|pt/i,
  indent_first: /ein(?:zug|gerückt|zurück|rück)|indent/i, indent_hanging: /häng|hang|ein(?:zug|gerückt|rück)/i, indent_left: /ein(?:zug|gerückt|rück)|indent/i, consecutive: /laufend|durch|reihenfolge|lücke|nacheinander|consecutive|order|sequen/i, mentioned_before: /vor|erst|zuerst|before|first/i,
  text_follows: /text|direkt|folg|aufeinander|follow/i, sibling: /geschwister|allein|einzeln|zwei|mindestens|weiter|1\.2|sibling|two|single/i, first_person: /(?<!\p{L})(?:ich|wir|man)(?!\p{L})|person|first|(?<!\p{L})(?:I|we)(?!\p{L})/iu, has_page: /seite|page/i, style: /klammer|autor|name|jahr|numm|zahl|bracket|author|number|harvard|apa/i,
  decimals: /komma|dezimal|stelle|decimal|digit|place/i, sorted: /alphab|sortier|geordnet|sort/i, has_doi: /doi/i, has_url: /link|url|internet|web|online/i, has_access_date: /zugriff|abruf|aufgerufen|besucht|datum|access|retriev|visit|date/i,
  chars: /zeichen|buchstab|lang|läng|kurz|character|letter|long|short/i, pages: /seite|page/i, margin_top: /r(?:a|ä)nd|margin/i, margin_bottom: /r(?:a|ä)nd|margin/i, margin_left: /r(?:a|ä)nd|margin/i, margin_right: /r(?:a|ä)nd|margin/i, a4: /a4/i, landscape: /quer|hoch|landscape|portrait/i,
  page_numbers: /seitenzahl|seitennumm|nummeri|page/i, toc: /inhalt|content/i, hyphenation: /trenn|hyphen/i, position: /erst|anfang|begin|start|first|zweit|second|dritt|third/i, position_from_end: /letzt|ende|schluss|abschl|last|end/i,
  align: /zentr|mitt|bündig|block|links|rechts|cent|left|right|justif/i, italic: /kursiv|schräg|ital/i, bold: /fett|bold/i, numbered: /num|nr\.|zahl/i, listed: /verzeichnis|liste?\b|bibliogra|reference/i,
  mentioned: /text|verw(?:ie|ei)s|erwähn|bezug|bezieh|hinweis|hingewiesen|genannt|refer|mention/i, caption: new RegExp(`schrift|titel|legende|caption|title|legend|${NAMED}`, "iu"), caption_position: /schrift|beschreib|bezeichn|titel|legende|caption|title|legend/i,
  level: /ebene|kapitel|punkt|titel|gliederung|ordnung|überschrift|abschnitt|level|heading|chapter|section/i, new_page: /seite|page/i, line_spacing: /zeile|line|spac/i, words: /w(?:o|ö)rt|word|lang|läng|kurz|long|short/i, sentences: /s(?:a|ä)tz|sentence/i, paragraphs: /abs(?:a|ä)tz|paragraph/i,
  digits: /ausgeschr|ausschreib|schreib\p{L}* .*aus|ziffer|wort|spell|written|digits?/iu,
  letters: /groß|klein|versal|buchstab|capital|upper|lower|caps|title case/i, has_citation: /quell|beleg|zit|litera|cit|source|refer/i, cited: /zit|text|verwend|cit|used/i, has_number: /zahl|ziffer|wert|number|digit|value/i, space_before_unit: /leer|abstand|space/i, decimal_sign: /komma|punkt|dezimal|comma|point|decimal/i,
  uncertainty: /fehler|unsicher|abweich|±|uncert|error/i, explained: /erkl|schreib|schrieb|defin|erläut|einge|einführ|expla|spell|introd/i,
};
/** Signs that people call by their name. */
export const SIGNS: [sign: string, name: RegExp][] = [
  ["!", /ausrufe?zeichen|exclamation (?:marks?|points?)/], ["?", /fragezeichen|question marks?/], [";", /semikol(?:on|a|ons)|strichpunkte?|semicolons?/], [":", /doppelpunkte?|colons?/], ["–", /gedankenstriche?|dash(?:es)?/], ["(", /(?:runde )?klammern?|parenthes[ie]s/],
  ["&", /und-zeichen|ampersands?/], ["/", /schrägstriche?|slash(?:es)?/], ["…", /auslassungspunkte?|ellips[ie]s/], ["%", /prozentzeichen|percent signs?/],
];
export const NUMBERS: Record<string, number> = { ein: 1, eine: 1, einen: 1, eins: 1, one: 1, zwei: 2, two: 2, drei: 3, three: 3, vier: 4, four: 4, fünf: 5, five: 5, sechs: 6, six: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, ten: 10, elf: 11, eleven: 11, zwölf: 12, twelve: 12, dreizehn: 13, thirteen: 13, vierzehn: 14, fünfzehn: 15, fifteen: 15, zwanzig: 20, twenty: 20, dreißig: 30, thirty: 30, vierzig: 40, fünfzig: 50, fifty: 50, hundert: 100, hundred: 100, zweihundert: 200, tausend: 1000, thousand: 1000 };
/** Does everything in the plan come from the rule? A number or a name that is not in it was made up. */
function comesFrom(p: Plan, rule: string): boolean {
  if (whyNot(rule)) return false;
  const low = rule.toLowerCase();
  const said = new Set([...low.matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(",", "."))).concat([...low.matchAll(/\p{L}+/gu)].flatMap((m) => NUMBERS[m[0]] ?? [])));
  if (/anderthalb|eineinhalb/.test(low)) said.add(1.5);
  if (/einzeilig|einfach|single/.test(low)) said.add(1);
  if (/doppelt|zweizeilig|double|zweite|second/.test(low)) said.add(2);
  if (/dritte|third/.test(low)) said.add(3);
  if (/vierte|fourth/.test(low)) said.add(4);
  if (/fünfte|fifth/.test(low)) said.add(5);
  if (/hälfte|half/.test(low)) said.add(50);
  if (/zwei ?drittel|two[ -]thirds/.test(low)) said.add(67);
  if (/drei ?viertel|three[ -]quarters/.test(low)) said.add(75);
  if (/drittel|third/.test(low)) said.add(33);
  if (/viertel|quarter/.test(low)) said.add(25);
  for (const m of low.matchAll(/(\p{L}{3,})mal(?!\p{L})/gu)) if (NUMBERS[m[1]]) said.add(NUMBERS[m[1]]);
  if (p.amount && p.amount.n > 1 && ![0, -1, 1].some((d) => said.has(p.amount!.n + d))) return false;
  return [...p.only, ...p.must].every((k) => {
    if (EVIDENCE[k.prop] && !EVIDENCE[k.prop].test(rule)) return false;
    if (typeof k.value === "number") {
      // One and none are often only meant: "keine", "mehr als ein Satz". Lengths and distances are said.
      if (k.value === 0 && k.op !== ">=" && !/^(?:words|chars)$/.test(k.prop)) return true;
      if (k.value === 1 && /^(?:sentences|paragraphs|level|position|count_)/.test(k.prop)) return true;
      if (said.size === 0 && /ein(?!e? ?leer)|zwei|a\b/i.test(rule) && k.value === 2 && !/^(?:words|chars)$/.test(k.prop)) return true;
      return (k.prop === "level" && k.value <= 3 && /haupt|unter|main|sub/i.test(rule)) || [k.value, k.value - 1, k.value + 1].some((n) => said.has(n));
    }
    // "Every source needs a place" does not mean that the word "place" has to be there.
    if ((k.prop === "text" || k.prop === "caption") && k.op !== "not_empty" && /\p{L}{2}/u.test(String(k.value)) && !/["'„“”‚‘’»«]|(?<!\p{L})(?:wort|wörter|worte|begriff|ausdruck|ausdrücke|formulierung|wie|words?|terms?|phrases?|like)(?!\p{L})/iu.test(rule)) return false;
    if (KINDS[p.kind][k.prop] === T && k.op !== "not_empty") return String(k.value).toLowerCase().split("|").every((x) => low.includes(x.trim().slice(0, Math.max(3, x.trim().length - 2))) || /^[.!?:;]$/.test(x.trim()) || SIGNS.some(([sign, re]) => sign === x.trim() && re.test(low)));
    return true;
  });
}

/** What a rule may demand, and the properties that would cover it. */
const DEMANDS: [RegExp, string[]][] = [
  [/(?<!\p{L})(?:unter(?:halb)?|über|oberhalb|darunter|darüber|oben|above|below|under(?:neath)?)(?!\p{L})(?=.*(?:schrift|abbild|bild|tabell|grafik|titel|caption|figure|table))/iu, ["caption_position", "margin_top", "margin_bottom", "words", "size", "title"]],
  [/kursiv|schräg gestellt|italic/iu, ["italic"]], [/(?<!\p{L})(?:halb)?fett|(?<!\p{L})bold/iu, ["bold"]], [/unterstrichen|underlined/iu, ["underlined"]],
  [/(?<!\p{L})(?:zentriert|mittig|cent(?:er|re)d)|links-?bündig|rechts-?bündig|blocksatz|justified/iu, ["align", "page_numbers"]],
  [/(?<!\p{L})(?:vor (?:ihre[mrn]?|seine[mrn]?) |vorher|bevor|zuvor)/iu, ["mentioned_before", "comes_before", "position", "space_before", "year"]],
  [/(?:formel|gleichungs|abbildungs|tabellen|abkürzungs)verzeichnis|list of/iu, ["listed", "title", "toc", "comes_before", "comes_after"]],
  [/im (?:fließ)?text (?:erwähn|genannt|verwiesen|aufgegriffen)|verw(?:ie|ei)s/iu, ["mentioned", "mentioned_before", "cited", "has_page", "style", "has_citation", "listed"]],
  [/seitenzahl|page number/iu, ["has_page", "page_numbers"]],
  [/nummeriert|numbered/iu, ["numbered", "consecutive", "page_numbers"]], [GAPLESS, ["consecutive"]], [/durchgehend/iu, ["consecutive", "numbered"]],
  [new RegExp(`(?<!\\p{L})(?:und|mit|eine[rn]?) ${NAMED}`, "iu"), ["caption", "caption_position", "title"]],
  [/alphabetisch|alphabetical/iu, ["sorted"]], [/zeilenabstand|einzeilig|line spacing/iu, ["line_spacing"]], [/einzug|eingerückt|indent/iu, ["indent_first", "indent_hanging", "indent_left"]],
  [/(?<!\p{L})(?:schwarz|blau|rot|grün|grau)(?:e[rsnm]?)?(?!\p{L})/iu, ["color"]], [/neue[nr]? seite|new page/iu, ["new_page"]], [/zugriffsdatum|abrufdatum|access date/iu, ["has_access_date"]], [/(?<!\p{L})doi(?!\p{L})/iu, ["has_doi"]],
  [/(?:mit|einen|einem) punkt|(?:period|full stop)/iu, ["text", "caption", "title", "decimal_sign"]], [/quellenangabe|(?<!\p{L})beleg/iu, ["has_citation", "listed", "has_page", "style", "count_citation", "text"]],
  [/großbuchstabe|großgeschrieben|groß geschrieben|kleingeschrieben|klein geschrieben|versalien|capital letter/iu, ["letters"]],
];
const THINGS: [RegExp, string[]][] = [
  [/(?<!\p{L})(?:tabellen?|tables?)(?!\p{L})/iu, ["table", "figure_or_table", "caption"]], [/(?<!\p{L})(?:abbildung(?:en)?|bild(?:er)?|gra(?:f|ph)iken?|graphen|diagramme?|figures?)(?!\p{L})/iu, ["figure", "figure_or_table", "caption"]],
  [/(?<!\p{L})(?:formeln?|gleichung(?:en)?|formulas?|equations?)(?!\p{L})/iu, ["formula"]], [/(?<!\p{L})(?:fußnoten?|footnotes?)(?!\p{L})/iu, ["footnote"]],
];
export const unmet = (rule: string, props: ReadonlySet<string>) => DEMANDS.flatMap(([re, by]) => { const m = re.exec(rule); return m && !by.some((x) => props.has(x)) ? [m[0].trim()] : []; });
/** Parts of a rule that its plan leaves out, in the words of the rule. Nothing may get lost in silence. */
export function leftOut(p: Plan, written: string): string[] {
  const rule = examples(bare(written));
  const conditions = [...p.only, ...p.must], props = new Set(conditions.map((k) => k.prop));
  const counted = [...props].filter((x) => x.startsWith("count_")).map((x) => x.slice(6));
  const things = THINGS.flatMap(([re, by]) => { const m = re.exec(rule); return m && !by.includes(p.kind) && !counted.some((x) => by.includes(x)) ? [m[0]] : []; });
  const words = [...things, ...unmet(rule, props)];
  const has = new Set([...conditions.flatMap((k) => (typeof k.value === "number" ? [k.value, k.value - 1, k.value + 1] : (String(k.value).match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(",", "."))))), ...(p.amount ? [-1, 0, 1].map((d) => p.amount!.n + d) : [])]);
  const numbers = [...rule.matchAll(/(?<![\p{L}\d.])\d+(?:[.,]\d+)?(?![\d.]*\d|\.\s*(?:ebene|ordnung|person))/giu)].map((m) => m[0]).filter((x) => !has.has(Number(x.replace(",", "."))));
  return [...new Set([...words, ...numbers])];
}

/** Shapes that fit the grammar and still are not what anybody would ask for. */
function makesSense(p: Plan, rule: string): boolean {
  // Quotations are found by their indent, so asking them for one would always be met.
  // Names of substances or people are not all words, and no paper consists of one word only.
  if (p.kind === "word" && !/w(?:o|ö)rt|word|begriff|term|alles|text|[„“”"]/i.test(rule)) return false;
  if (p.kind === "word" && !p.some && !p.amount && p.must.some((k) => k.prop === "text" && !/^not/.test(k.op))) return false;
  // "Write out numbers up to twelve" is not "every sentence has a number": who demands something of
  // every sentence says "sentence", and a number in the rule has to turn up in what is checked.
  const holder = { sentence: /s(?:a|ä)tz|sentence/i, paragraph: /abs(?:a|ä)tz|paragraph/i, section: /kapitel|abschnitt|chapter|section/i }[p.kind as string];
  if (holder && !p.some && !p.amount && !holder.test(rule) && !(p.kind === "section" && p.sections.length) && p.must.some((k) => (/^has_|^explained$/.test(k.prop) && k.value === true) || (k.prop === "text" && !/^not/.test(k.op)))) return false;
  const all = [...p.only, ...p.must], loose = examples(rule).replace(/[„“”"»«][^„“”"»«]*[„“”"»«]/g, "").toLowerCase();
  const numbers = [...[...loose.matchAll(/(?<![\p{L}\d.])\d+(?:[.,]\d+)?(?![\p{L}\d])/gu)].map((m) => Number(m[0].replace(",", "."))), ...[...loose.matchAll(/\p{L}+/gu)].map((m) => NUMBERS[m[0]] ?? 0).filter((n) => n > 1)];
  const used = all.flatMap((k) => (typeof k.value === "number" ? [k.value] : (String(k.value).match(/\d+(?:[.,]\d+)?/g) ?? []).map((x) => Number(x.replace(",", ".")))));
  if (numbers.length && !p.amount && !numbers.some((n) => used.some((u) => Math.abs(u - n) <= 1))) return false;
  // Something to be avoided cannot be what every one of them has to have.
  if (/vermeid|verzicht|verboten|unzulässig|untersagt|(?<!\p{L})tabu|avoid|forbidden/iu.test(rule) && !/[,;]|(?<!\p{L})(?:und|statt|sondern|and|but)(?!\p{L})/iu.test(rule) && !p.amount && p.must.every((k) => k.value === true || (/^(?:>|>=)$/.test(k.op) && k.value !== 0) || (typeof k.value === "string" && !/^not/.test(k.op) && k.op !== "is"))) return false;
  return !all.some((k) => /contains$/.test(k.op) && String(k.value).trim() === ".") && !(p.kind === "quote" && p.must.some((k) => k.prop === "indent_left" && k.value === 0));
}
/** Which units belong to what is measured. */
const UNITS: [RegExp, string][] = [
  [/temperatur/i, "°C|°F|K"], [/volum/i, "L|l|mL|ml|dL|cL|µL|μL|µl|μl"], [/mass|gewicht|weight|einwaage/i, "kg|g|mg|µg|μg|ng"], [/dr(?:u|ü)ck|pressure/i, "Pa|hPa|kPa|MPa|mbar|bar"], [/zeit(?!en\p{L})|dauer|time|duration/iu, "ms|s|min|h"],
  [/energie|energy/i, "J|kJ|eV"], [/konzentration|concentration/i, "mol/L|mol/l|g/L|g/l|mg/L|mg/l|M"], [/länge|abst(?:a|ä)nd|wellenlänge|length|distance/i, "nm|µm|μm|mm|cm|dm|m|km"], [/spannung|voltage/i, "mV|V|kV"], [/strom|current/i, "mA|A"], [/leistung|power/i, "W|kW|MW"], [/frequenz|frequency/i, "Hz|kHz|MHz|GHz"],
];
/** A kept plan of the model, judged again: what counted as fitting once may not do so any more. */
export const stillFits = (p: Plan, written: string) => { const rule = bare(written), only = p.kind === "quantity" ? [] : p.only; return comesFrom({ ...p, only }, rule) && makesSense(p, rule); };
/** The answer of the model as a plan. Null: the answer made no sense. */
export function readAnswer(raw: string, written: string): Answer | null {
  const rule = bare(written);
  try {
    const p = JSON.parse(raw);
    if (p.check === "content" || p.check === "impossible") return whyNot(rule) ?? (p.check === "content" ? "meaning" : "other");
    const many = /^(at_least|at_most|exactly)_(\d+|one)(_percent)?$/.exec(p.how_many);
    const amount = many && { op: ({ at_least: ">=", at_most: "<=", exactly: "=" } as const)[many[1] as "exactly" | "at_least"], n: many[2] === "one" ? 1 : Number(many[2]), ...(many[3] && { percent: true as const }) };
    const some = amount?.op === ">=" && amount.n === 1 && !amount.percent;
    const kind = BACK[p.kind] ?? p.kind;
    const cs = (x: Condition[]) => x.map((k) => {
      const prop = BACK[k.prop] ?? k.prop;
      return { ...k, prop, value: typeof k.value === "string" && Array.isArray(KINDS[kind as Kind]?.[prop]) ? BACK[k.value] ?? k.value : k.value };
    });
    // A chapter "Sicherheit" may also be called "7 Sicherheitshinweise".
    const must = cs(p.must).map((k) => (k.prop === "title" && k.op === "equals" ? { ...k, op: "contains" as const } : k));
    // "Under every picture belongs a caption": where it stands is half of the rule.
    const side = /figur|tab/.test(kind) && !must.some((k) => k.prop === "caption_position") && /(?<!\p{L})(unter|über|above|below|under)(?:halb)? (?:der |die |den |dem |alle[nr]? |jede[rsmn]? |eine[rmn]? |each |every |all |the |a )?(?:abb|bild|tab|graf|graph|diagr|figure|picture|table)/iu.exec(rule);
    if (side) {
      const i = must.findIndex((k) => k.prop === "caption" && k.op === "not_empty");
      if (i >= 0) must[i] = c("caption_position", "is", /^(?:ü|a)/i.test(side[1]) ? "above" : "below");
    }
    // "a chapter A or B": the model asks for both names in one title
    const names = must.filter((k) => k.prop === "title" && k.op === "contains");
    if (names.length > 1 && names.length === must.length && /oder|\bor\b|\//i.test(rule)) must.splice(0, must.length, { ...names[0], value: names.map((k) => k.value).join("|") });
    // "before it appears" is more than being mentioned somewhere
    if (/(?<!\p{L})(?:vor (?:ihre[mrn]?|seine[mrn]?|de[mr]) |vorher|bevor|zuvor|before)/iu.test(rule)) for (const [i, k] of must.entries()) if (k.prop === "mentioned") must[i] = { ...k, prop: "mentioned_before" };
    // "Numbered consecutively" is more than having a number: a gap or a wrong order counts too.
    if (GAPLESS.test(rule) && Object.hasOwn(KINDS[kind as Kind] ?? {}, "consecutive") && !must.some((k) => k.prop === "consecutive")) for (const [i, k] of must.entries()) if (k.prop === "numbered" && k.value === true) must[i] = { ...k, prop: "consecutive" };
    const only = cs(p.only_if).map((k) => (k.prop === "title" && k.op === "equals" ? { ...k, op: "contains" as const } : k));
    // "Temperatures in °C" says nothing about masses.
    let units = "";
    if (kind === "quantity" && must.length === 1 && only.every((k) => k.prop === "unit" && k.value === must[0].value) && must.some((k) => k.prop === "unit" && !/^not/.test(k.op))) {
      units = UNITS.find(([re]) => re.test(rule))?.[1] ?? "";
      if (!units) return "unsure";
      only.length = 0;
    }
    // A chapter by its name is a chapter by its role, whatever the file calls it. Roles the rule does not name are made up.
    let sections = (p.sections as string[]).map((r) => (BACK[r] ?? r) as Role).filter((r) => roles(rule).includes(r));
    const named = kind === "section" && only.length === 1 && only[0].prop === "title" ? roles(String(only[0].value)) : [];
    if (named.length === 1) { only.pop(); sections = named; }
    // "avoid a fourth level" is "three at most"
    if (kind === "heading" && /vermeid|verzicht|(?<!\p{L})kein|(?<!\p{L})nicht(?!\p{L})|avoid|(?<!\p{L})no(?:t)?(?!\p{L})/iu.test(rule) && /vierte|fünfte|fourth|fifth|\d\. (?:gliederungs)?ebene/i.test(rule)) for (const [i, k] of must.entries()) if (k.prop === "level" && /^(?:=|>=|>)$/.test(k.op) && typeof k.value === "number") must[i] = c("level", "<=", k.op === ">" ? k.value : k.value - 1);
    // "between 1 and 25 words" says no more than "at most 25 words"
    const plan = sanitizePlan({ kind, sections, only, must: must.filter((k, i) => must.findIndex((o) => o.prop === k.prop && o.op === k.op && o.value === k.value) === i).filter((k, i, must) => must.length < 2 || !(k.op === ">=" && typeof k.value === "number" && k.value <= 1 || k.op === ">" && k.value === 0) || !must.some((o, j) => j !== i && o.prop === k.prop)), some, ...(amount && !some && { amount }) });
    if (!plan || !comesFrom(plan, rule) || !makesSense(plan, rule)) return whyNot(rule) ?? "unsure";
    // "the appendix comes last, at most once" is a rule about the place
    if (plan.amount && plan.must.every((k) => /^position/.test(k.prop))) delete plan.amount;
    if (units) plan.only.push(c("unit", "equals", units));
    return plan;
  } catch {
    return null;
  }
}

/* ---- The plan as a sentence. This is what people see and judge, so it is made from the plan alone. ---- */

type Lang = "de" | "en";
const NAMES: Record<Lang, Record<Kind, [every: string, pronoun: string, some: string, many: string]>> = {
  de: {
    formula: ["jede Formel", "sie", "eine Formel", "Formeln"], figure: ["jede Abbildung", "sie", "eine Abbildung", "Abbildungen"], table: ["jede Tabelle", "sie", "eine Tabelle", "Tabellen"], figure_or_table: ["jede Abbildung und Tabelle", "sie", "eine Abbildung oder Tabelle", "Abbildungen oder Tabellen"],
    heading: ["jede Überschrift", "sie", "eine Überschrift", "Überschriften"], paragraph: ["jeder Absatz", "er", "ein Absatz", "Absätze"], sentence: ["jeder Satz", "er", "ein Satz", "Sätze"], quantity: ["jede Zahl mit Einheit", "sie", "eine Zahl mit Einheit", "Zahlen mit Einheit"],
    reference: ["jede Quelle im Literaturverzeichnis", "sie", "eine Quelle", "Quellen im Literaturverzeichnis"], abbreviation: ["jede Abkürzung", "sie", "eine Abkürzung", "Abkürzungen"], section: ["jedes Kapitel", "es", "ein Kapitel", "Kapitel"], document: ["der ganze Text", "er", "der ganze Text", "Text"],
    caption: ["jede Beschriftung", "sie", "eine Beschriftung", "Beschriftungen"], footnote: ["jede Fußnote", "sie", "eine Fußnote", "Fußnoten"], quote: ["jedes eingerückte Zitat", "es", "ein eingerücktes Zitat", "eingerückten Zitate"], word: ["jedes Wort", "es", "ein Wort", "Wörter"], numeral: ["jede Zahl ohne Einheit", "sie", "eine Zahl ohne Einheit", "Zahlen ohne Einheit"],
    quotation: ["jedes wörtliche Zitat", "es", "ein wörtliches Zitat", "wörtlichen Zitate"], citation: ["jede Quellenangabe im Text", "sie", "eine Quellenangabe im Text", "Quellenangaben im Text"],
  },
  en: {
    formula: ["every formula", "it", "a formula", "formulas"], figure: ["every figure", "it", "a figure", "figures"], table: ["every table", "it", "a table", "tables"], figure_or_table: ["every figure and table", "it", "a figure or table", "figures or tables"],
    heading: ["every heading", "it", "a heading", "headings"], paragraph: ["every paragraph", "it", "a paragraph", "paragraphs"], sentence: ["every sentence", "it", "a sentence", "sentences"], quantity: ["every number with a unit", "it", "a number with a unit", "numbers with a unit"],
    reference: ["every source in the bibliography", "it", "a source", "sources in the bibliography"], abbreviation: ["every abbreviation", "it", "an abbreviation", "abbreviations"], section: ["every chapter", "it", "a chapter", "chapters"], document: ["the whole text", "it", "the whole text", "text"],
    caption: ["every caption", "it", "a caption", "captions"], footnote: ["every footnote", "it", "a footnote", "footnotes"], quote: ["every indented quotation", "it", "an indented quotation", "indented quotations"], word: ["every word", "it", "a word", "words"], numeral: ["every number without a unit", "it", "a number without a unit", "numbers without a unit"],
    quotation: ["every quotation", "it", "a quotation", "quotations"], citation: ["every citation in the text", "it", "a citation in the text", "citations in the text"],
  },
};
export const ROLE_NAMES: Record<Lang, Record<Role, string>> = {
  de: { abstract: "Zusammenfassung", introduction: "Einleitung", theory: "Theorie", method: "Durchführung", results: "Ergebnisse", discussion: "Diskussion", conclusion: "Fazit", references: "Literaturverzeichnis", appendix: "Anhang" },
  en: { abstract: "Abstract", introduction: "Introduction", theory: "Theory", method: "Methods", results: "Results", discussion: "Discussion", conclusion: "Conclusion", references: "References", appendix: "Appendix" },
};
const LISTS: Record<Lang, Partial<Record<Kind, string>>> = {
  de: { formula: "Formelverzeichnis", figure: "Abbildungsverzeichnis", table: "Tabellenverzeichnis", figure_or_table: "Abbildungs- oder Tabellenverzeichnis", abbreviation: "Abkürzungsverzeichnis", citation: "Literaturverzeichnis" },
  en: { formula: "list of formulas", figure: "list of figures", table: "list of tables", figure_or_table: "list of figures or tables", abbreviation: "list of abbreviations", citation: "bibliography" },
};
const COUNTED: Record<Lang, Record<string, [one: string, many: string]>> = {
  de: { words: ["Wort", "Wörter"], sentences: ["Satz", "Sätze"], paragraphs: ["Absatz", "Absätze"], count_figure: ["Abbildung", "Abbildungen"], count_table: ["Tabelle", "Tabellen"], count_formula: ["Formel", "Formeln"], count_reference: ["Quelle", "Quellen"], chars: ["Zeichen", "Zeichen"], pages: ["Seite", "Seiten"], count_section: ["Kapitel", "Kapitel"], count_heading: ["Überschrift", "Überschriften"], count_citation: ["Quellenangabe", "Quellenangaben"], count_quotation: ["wörtliches Zitat", "wörtliche Zitate"], count_footnote: ["Fußnote", "Fußnoten"], count_abbreviation: ["Abkürzung", "Abkürzungen"], decimals: ["Nachkommastelle", "Nachkommastellen"] },
  en: { words: ["word", "words"], sentences: ["sentence", "sentences"], paragraphs: ["paragraph", "paragraphs"], count_figure: ["figure", "figures"], count_table: ["table", "tables"], count_formula: ["formula", "formulas"], count_reference: ["source", "sources"], chars: ["character", "characters"], pages: ["page", "pages"], count_section: ["chapter", "chapters"], count_heading: ["heading", "headings"], count_citation: ["citation", "citations"], count_quotation: ["quotation", "quotations"], count_footnote: ["footnote", "footnotes"], count_abbreviation: ["abbreviation", "abbreviations"], decimals: ["decimal place", "decimal places"] },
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
    equals: [de ? "lautet" : "reads", `${start}${words}`], starts_with: [de ? "beginnt" : "starts", `${start}${de ? "mit" : "with"} ${words}`], not_starts_with: [de ? "beginnt" : "starts", `${start}${de ? "nicht mit" : "not with"} ${words}`], ends_with: [de ? "endet" : "ends", `${start}${de ? "mit" : "with"} ${words}`], not_ends_with: [de ? "endet" : "ends", `${start}${de ? "nicht mit" : "not with"} ${words}`],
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
    case "letters": return {
      capitals: [de ? "steht" : "is", `${no}${de ? "ganz in Großbuchstaben" : "in capital letters"}`], lower: [de ? "steht" : "is", `${no}${de ? "ganz in Kleinbuchstaben" : "in lower case"}`],
      initial: [de ? "beginnt" : "starts", `${no}${de ? "mit einem Großbuchstaben" : "with a capital letter"}`], each_word: [de ? "hat" : "has", yes ? (de ? "alle Wörter großgeschrieben, kurze ausgenommen" : "all words capitalised, short ones left out") : de ? "nicht alle Wörter großgeschrieben" : "not all words capitalised"],
    }[v as string] as [string, string];
    case "underlined": return [de ? "ist" : "is", `${no}${de ? "unterstrichen" : "underlined"}`];
    case "color": return [de ? "ist" : "is", no + (de ? { black: "schwarz", gray: "grau", red: "rot", blue: "blau", green: "grün", other: "andersfarbig" } : { black: "black", gray: "grey", red: "red", blue: "blue", green: "green", other: "in another colour" })[v as string]];
    case "space_before": case "space_after": return [de ? "hat" : "has", `${size} ${num} pt ${k.prop === "space_before" ? (de ? "Abstand davor" : "space before it") : de ? "Abstand danach" : "space after it"}`];
    case "indent_first": case "indent_hanging": case "indent_left": return [de ? "hat" : "has", `${size} ${num} cm ${(de ? { indent_first: "Einzug in der ersten Zeile", indent_hanging: "hängenden Einzug", indent_left: "Einzug links" } : { indent_first: "indent in the first line", indent_hanging: "hanging indent", indent_left: "indent on the left" })[k.prop]}`];
    case "margin_top": case "margin_bottom": case "margin_left": case "margin_right": return [de ? "hat" : "has", `${size} ${num} cm ${(de ? { margin_top: "Rand oben", margin_bottom: "Rand unten", margin_left: "Rand links", margin_right: "Rand rechts" } : { margin_top: "margin at the top", margin_bottom: "margin at the bottom", margin_left: "margin on the left", margin_right: "margin on the right" })[k.prop]}`];
    case "a4": return [de ? "hat" : "has", `${no}${de ? "das Format A4" : "the size A4"}`];
    case "landscape": return [de ? "steht" : "is", `${de ? (yes ? "im Querformat" : "im Hochformat") : yes ? "in landscape" : "in portrait"}`];
    case "page_numbers": return [de ? "hat" : "has", de ? (yes ? "Seitenzahlen" : "keine Seitenzahlen") : yes ? "page numbers" : "no page numbers"];
    case "toc": return [de ? "hat" : "has", de ? `${yes ? "ein" : "kein"} Inhaltsverzeichnis` : `${yes ? "a" : "no"} table of contents`];
    case "hyphenation": return [de ? "hat" : "has", de ? `${yes ? "" : "keine "}automatische Silbentrennung` : `${yes ? "" : "no "}automatic hyphenation`];
    case "consecutive": return [de ? "ist" : "is", `${no}${de ? "ohne Lücke nummeriert" : "numbered without gaps"}`];
    case "mentioned_before": return [de ? "wird" : "is", `${no}${de ? "schon vorher im Text erwähnt" : "mentioned in the text before it appears"}`];
    case "text_follows": return [de ? "hat" : "has", de ? `${yes ? "" : "keinen "}Text, bevor die nächste Überschrift kommt` : `${yes ? "" : "no "}text before the next heading`];
    case "sibling": return [de ? "hat" : "has", de ? `${yes ? "mindestens eine" : "keine"} weitere auf derselben Ebene neben sich` : `${yes ? "at least one" : "no"} other on the same level beside it`];
    case "first_person": return [de ? "enthält" : "contains", de ? (yes ? "„ich“ oder „wir“" : "weder „ich“ noch „wir“") : yes ? "“I” or “we”" : "neither “I” nor “we”"];
    case "has_page": return [de ? "hat" : "has", de ? `${yes ? "eine" : "keine"} Seitenzahl` : `${yes ? "a" : "no"} page number`];
    case "style": return [de ? "hat" : "has", `${no}${v === "number" ? (de ? "die Form [1]" : "the form [1]") : de ? "die Form Name und Jahr" : "the form name and year"}`];
    case "of": return [de ? "gehört" : "belongs", `${no}${v === "table" ? (de ? "zu einer Tabelle" : "to a table") : de ? "zu einer Abbildung" : "to a figure"}`];
    case "digits": return [de ? "ist" : "is", de ? (yes ? "in Ziffern geschrieben" : "ausgeschrieben") : yes ? "written in digits" : "written out"];
    case "value": return [de ? "ist" : "is", `${size} ${num}`];
    case "sorted": return [de ? "steht" : "is", `${no}${de ? "in alphabetischer Reihenfolge" : "in alphabetical order"}`];
    case "has_doi": return [de ? "hat" : "has", `${de ? (yes ? "eine" : "keine") : yes ? "a" : "no"} DOI`];
    case "has_url": return [de ? "hat" : "has", de ? `${yes ? "einen" : "keinen"} Link` : `${yes ? "a" : "no"} link`];
    case "has_access_date": return [de ? "hat" : "has", de ? `${yes ? "ein" : "kein"} Zugriffsdatum` : `${yes ? "a" : "no"} date of access`];
    case "position": return [de ? "ist" : "is", v === 1 && k.op === "=" ? (de ? "das erste" : "the first one") : `${size} ${de ? "Nummer" : "number"} ${num}`];
    case "position_from_end": return [de ? "ist" : "is", v === 1 && k.op === "=" ? (de ? "das letzte" : "the last one") : `${size} ${de ? "Nummer" : "number"} ${num} ${de ? "von hinten" : "from the end"}`];
    case "comes_before": case "comes_after": return [de ? "steht" : "comes", `${/^not/.test(k.op) ? (de ? "nicht " : "not ") : ""}${k.prop === "comes_before" ? (de ? "vor" : "before") : de ? "nach" : "after"} ${words}`];
    case "new_page": return [de ? "beginnt" : "starts", de ? `${no}auf einer neuen Seite` : `${no}on a new page`];
    case "has_citation": return [de ? "hat" : "has", yes ? (de ? "eine Quellenangabe" : "a citation") : de ? "keine Quellenangabe" : "no citation"];
    case "has_number": return [de ? "enthält" : "contains", yes ? (de ? "eine Zahl" : "a number") : de ? "keine Zahl" : "no number"];
    case "unit": return k.op === "not_empty" ? [de ? "hat" : "has", de ? "eine Einheit" : "a unit"] : [de ? "hat" : "has", `${/^not/.test(k.op) ? (de ? "nicht die Einheit " : "not the unit ") : de ? "die Einheit " : "the unit "}${words}`];
    case "space_before_unit": return [de ? "hat" : "has", yes ? (de ? "ein Leerzeichen vor der Einheit" : "a space before the unit") : de ? "kein Leerzeichen vor der Einheit" : "no space before the unit"];
    case "decimal_sign": return v === "none" ? [de ? "hat" : "has", de ? (yes ? "keine Nachkommastellen" : "Nachkommastellen") : yes ? "no decimals" : "decimals"] : [de ? "hat" : "has", (de ? `${yes ? "ein" : "kein"} Dezimal${v === "," ? "komma" : "punkt"}` : `${yes ? "a" : "no"} decimal ${v === "," ? "comma" : "point"}`)];
    case "uncertainty": return [de ? "hat" : "has", yes ? (de ? "eine Messunsicherheit (±)" : "an uncertainty (±)") : de ? "keine Messunsicherheit (±)" : "no uncertainty (±)"];
    case "year": return [de ? "erschien" : "was published", `${(de ? { "=": "", "<=": "spätestens ", ">=": "frühestens ", "<": "vor ", ">": "nach " } : { "=": "in ", "<=": "in or before ", ">=": "in or after ", "<": "before ", ">": "after " })[k.op as "="]}${num}`];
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
  if (p.amount) {
    const a = p.amount, n = `${{ ">=": de ? "mindestens" : "at least", "<=": de ? "höchstens" : "at most", "=": de ? "genau" : "exactly" }[a.op]} ${a.n}${a.percent ? (de ? " Prozent" : " percent") : ""}`;
    const what = a.percent ? `${n} ${de ? `aller ${NAMES.de[p.kind][3].replace(/^(eingerückt|wörtlich)en /, "$1en ")}` : `of all ${NAMES.en[p.kind][3]}`}` : `${n}-mal ${some}`.replace("-mal", de ? "-mal" : a.n === 1 ? " time" : " times");
    return `${cap(what)}${where}${when}, ${de ? "für die gilt" : "for which this is true"}: ${must}.`.replace(", für die gilt", a.percent || some.startsWith("eine ") ? ", für die gilt" : ", für das gilt");
  }
  if (p.some) return de ? `Mindestens ${some}${where}${when}: ${must}.` : `At least ${some.replace(/^an? /, "one ")}${where}${when}: ${must}.`;
  return `${cap(p.kind === "section" && where ? (de ? "das Kapitel" : "the chapter") : every)}${where}${when}: ${must}.`;
}

/* ---- The check itself. ---- */

/** Small words stay small in English titles, and nobody expects capitals of ß. */
const looksLike = (s: string, how: string) =>
  how === "capitals" ? !/\p{Ll}/u.test(s.replaceAll("ß", "")) : how === "lower" ? !/\p{Lu}/u.test(s) : how === "initial" ? !/^[^\p{L}\d]*\p{Ll}/u.test(s) : (s.match(/\p{L}[\p{L}'’]*/gu) ?? []).every((x, i) => (i > 0 && x.length < 4) || /^\p{Lu}/u.test(x));
/** True, false, or undefined when the file does not say. */
export function holds(f: Fact, k: Condition): boolean | undefined {
  const v = f.props[k.prop];
  if (k.prop === "decimal_sign" && v === undefined) return true; // a whole number has no decimal sign to get wrong
  if (v === undefined || (typeof v === "number" && Number.isNaN(v))) return undefined;
  const w = k.value;
  if (k.prop === "letters") return looksLike(String(v), w as string) === (k.op === "is");
  if (k.prop === "comes_before" || k.prop === "comes_after") {
    // "Literaturverzeichnis" may be called "Quellen" in the file.
    const there = String(w).split("|").some((x) => String(v).split("\n").some((y) => y.toLowerCase().includes(x.trim().toLowerCase()) || roles(x).some((r) => roles(y).includes(r))));
    return there !== /^not/.test(k.op);
  }
  // Word stores whole twentieths of a point, so 2.5 cm never comes out exactly.
  const near = /^(?:margin|indent)_/.test(k.prop) ? 0.06 : k.prop === "line_spacing" ? 0.02 : 0;
  const one = (x: Value): boolean => {
    if (k.op === "is") return x === w;
    if (k.op === "is_not") return x !== w;
    if (typeof w === "number") return typeof x === "number" && { "=": Math.abs(x - w) <= near, "<": x < w - near, "<=": x <= w + near, ">": x > w + near, ">=": x >= w - near }[k.op as "="];
    // Units mean something else in capitals, all other words do not.
    const same = (s: unknown) => (k.prop === "unit" ? String(s).trim() : String(s).toLowerCase().trim());
    const a = same(x), any = String(w).split("|").map(same).filter(Boolean);
    // "g" is not in "mg", and "ich" is not in "nicht".
    const has = (b: string) => (k.prop === "unit" ? a === b || a.split("/").includes(b) : /^\p{L}{1,4}$/u.test(b) ? new RegExp(`(?<![\\p{L}])${b}(?![\\p{L}])`, "u").test(a) : a.includes(b));
    return { contains: any.some(has), not_contains: !any.some(has), equals: any.includes(a), starts_with: any.some((b) => a.startsWith(b)), not_starts_with: !any.some((b) => a.startsWith(b)), ends_with: any.some((b) => a.endsWith(b)), not_ends_with: !any.some((b) => a.endsWith(b)), not_empty: !!a }[k.op as "contains"];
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
  if (k.prop === "letters") return "";
  if (t === T) return k.prop === "font" || k.prop === "unit" ? String(v) : "";
  return phrase(f.kind, { prop: k.prop, op: "is", value: v }, lang).join(" ");
}

export type Outcome = { state: "ok" | "bad" | "open"; found: string; places: { text: string; where: string; value: string }[]; note?: string };

export function run(p: Plan, facts: Fact[], lang: Lang): Outcome {
  const de = lang === "de", many = NAMES[lang][p.kind][3];
  const inside = (f: Fact) => p.kind === "document" || !p.sections.length || roles(f.where).some((r) => p.sections.includes(r));
  const all = facts.filter((f) => (p.kind === "figure_or_table" ? f.kind === "figure" || f.kind === "table" : f.kind === p.kind));
  if (p.kind === "word") all.push(...wordFacts(facts));
  const near = all.filter(inside);
  const checks = near.map((f) => ({ f, on: p.only.map((k) => holds(f, k)) }));
  const meant = checks.filter((x) => x.on.every((v) => v === true)).map((x) => x.f);
  const unclear = checks.filter((x) => !x.on.includes(false) && x.on.includes(undefined)).length;
  // Only capitals are sure to be one; "HCl" and "Abb." count once the rule names them.
  const hint = p.kind !== "abbreviation" ? "" : de ? " Gezählt werden solche aus Großbuchstaben. Andere zählen mit, wenn sie als Beispiel in der Regel stehen: (z. B. „Abb.“)." : " Those in capitals are counted. Others count when the rule names them as an example: (e.g. “fig.”).";
  const open = (found: string): Outcome => ({ state: "open", found, places: [] });

  if (p.amount) {
    const { op, n, percent } = p.amount;
    if (percent && !meant.length) return open(de ? `Keine ${many} gefunden.` : `No ${many} found.`);
    const is = meant.map((f) => ({ f, ok: p.must.map((k) => holds(f, k)) })), hits = is.filter((x) => x.ok.every((v) => v === true)).map((x) => x.f);
    const maybe = unclear + is.filter((x) => !x.ok.includes(false) && x.ok.includes(undefined)).length;
    const share = (x: number) => (percent ? Math.round((x / meant.length) * 100) : x), least = share(hits.length), most = share(hits.length + maybe);
    const found = percent ? `${least} ${de ? "Prozent" : "percent"} (${hits.length} ${de ? "von" : "of"} ${meant.length})` : `${hits.length}-mal gefunden`.replace("-mal gefunden", de ? "-mal gefunden" : " found");
    const good = op === ">=" ? least >= n : op === "<=" ? most <= n : least === n && most === n, bad = op === ">=" ? most < n : op === "<=" ? least > n : least > n || most < n;
    if (!good && !bad) return open(de ? "In dieser Datei nicht zu erkennen." : "This file does not show it.");
    return { state: good ? "ok" : "bad", found, places: bad && (op === "<=" || least > n) ? hits.map((f) => ({ text: f.label, where: f.where, value: "" })) : [] };
  }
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
    return open(all.length ? (de ? "Darauf trifft in der Datei nichts zu." : "Nothing in the file matches this.") : de ? `Keine ${many} gefunden.`.replace("Keine Text", "Kein Text") + hint : `No ${many} found.${hint}`);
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
