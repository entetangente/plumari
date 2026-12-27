/** The things a paper is made of, as rules see them. Shared by the readers of files and by the check. */
export type FactKind = "formula" | "figure" | "table" | "heading" | "paragraph" | "sentence" | "quantity" | "reference" | "abbreviation" | "section" | "document" | "caption" | "footnote" | "quote" | "quotation" | "citation" | "word" | "numeral";
/** Several values when a thing is mixed, for example half of a line in italics. */
export type Value = string | number | boolean | (string | number | boolean)[];
export type Fact = { kind: FactKind; /** what people see of it */ label: string; where: string; props: Record<string, Value | undefined> };

export type Role = "abstract" | "introduction" | "theory" | "method" | "results" | "discussion" | "conclusion" | "references" | "appendix";

const TITLES: [Role, RegExp][] = [
  ["abstract", /zusammenfassung|abstract|kurzfassung|summary/i], ["introduction", /einleitung|einführung|zielsetzung|aufgabenstellung|introduction/i], ["theory", /theor|grundlagen|hintergrund|background/i],
  ["method", /durchführung|method|material|experiment|versuchs/i], ["results", /ergebnis|auswertung|resultat|results/i], ["discussion", /diskussion|fehler|discussion/i],
  ["conclusion", /fazit|schluss|ausblick|conclusion|outlook/i], ["references", /literatur|quellen|references|bibliograph/i], ["appendix", /anhang|appendix/i],
];
export const ROLES = TITLES.map(([r]) => r);
/** Lists at the front are no chapters of the text. */
export const isList = (title: string) => /(?:inhalts|formel|gleichungs|abbildungs|tabellen|abkürzungs|symbol|formelzeichen)verzeichnis|^(?:list of|table of|contents|inhalt$|abkürzungen$)/i.test(title);
/** "Ergebnisse und Diskussion" is both. */
export const roles = (title: string): Role[] => TITLES.filter(([, re]) => re.test(title)).map(([r]) => r);

const SPELLED = ["null", "eins?|eine[mnrs]?", "zwei|two", "drei|three", "vier|four", "fünf|five", "sechs|six", "sieben|seven", "acht|eight", "neun|nine", "zehn|ten", "elf|eleven", "zwölf|twelve"];
/** Numbers that count something: no measured values, no "Abb. 3", no dates, no sources. */
export function numerals(s: string) {
  const out: { at: number; length: number; value: number; digits: boolean }[] = [];
  for (const m of s.matchAll(/(?<![\p{L}\d.,:/–=±·×*+(\[^_-])(?<![=±·×*+–/:<>≈~-]\s)(\d{1,4})(?=\s+\p{L}{3,})/gu)) {
    const after = s.slice(m.index + m[0].length).trimStart();
    if (/(?:Abb(?:ildung(?:en)?|\.)|Tab(?:ellen?|\.)|Gl(?:eichung(?:en)?|\.)|Formeln?|Kapitel|Abschnitt|Seite|S\.|Nr\.|Nummer|Versuch|Ansatz|Gruppe|Teil|Schritt|Probe|Jahre?|Band|Anhang|Fig(?:ures?|\.)|Tables?|Eq\.|Chapter|Section|Page|p\.|No\.|Step|Group|Sample|Experiment|Messung|Messreihe|Aufgabe|Stufe|Phase|Typ|Variante|Lösung|Kolben|Type|Task|Solution|bis|und|to|and|\d)\s*$/iu.test(s.slice(0, m.index)) && !/(?:\p{Ll}{2}\s+(?:und|and))\s*$/u.test(s.slice(0, m.index))) continue;
    if (/^(?:prozent|grad|percent|degrees?|minuten?|min|sekunden?|stunden?|tagen?|hours?|minutes?|seconds?|mol|bar|gramm|kilo|milli|liter|meter|zenti|volt|watt|joule|kelvin|uhr|januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember|january|february|march|may|june|july|october|december)/i.test(after)) continue;
    out.push({ at: m.index, length: m[0].length, value: Number(m[1]), digits: true });
  }
  SPELLED.forEach((w, n) => { if (n > 1) for (const m of s.matchAll(new RegExp(`(?<!\\p{L})(?:${w})(?!\\p{L})`, "giu"))) out.push({ at: m.index, length: m[0].length, value: n, digits: false }); });
  return out;
}
export const numeralFacts = (s: string, where: string): Fact[] =>
  numerals(s).map((x) => ({ kind: "numeral", where, label: s.slice(x.at, x.at + x.length + 25).replace(/\s+\S*$/, "") || s.slice(x.at, x.at + x.length), props: { value: x.value, digits: x.digits } }));
const perWord = new WeakMap<Fact[], Fact[]>();
/** Every word as a thing of its own, made only when a rule asks for it. Units are no words. */
export function wordFacts(facts: Fact[]): Fact[] {
  let out = perWord.get(facts);
  if (!out) perWord.set(facts, (out = facts.filter((f) => f.kind === "sentence" || f.kind === "heading").flatMap((f) => {
    const s = String(f.props.text);
    return [...s.matchAll(/\p{L}[\p{L}\p{M}'’-]*/gu)].filter((m) => !/\d\s?$/.test(s.slice(Math.max(0, m.index - 2), m.index))).map((m): Fact => ({ kind: "word", where: f.where, label: m[0], props: { text: m[0], chars: m[0].length, letters: m[0].length > 1 ? m[0] : undefined } }));
  })));
  return out;
}
