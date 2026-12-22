const opsEn = { case: "Change case", trim: "Trim lines", spaces: "Collapse spaces", emptyLines: "Remove empty lines", dedupe: "Remove duplicate lines", sort: "Sort lines", reverse: "Reverse order", shuffle: "Shuffle lines", number: "Number lines", wrapEach: "Text before and after each line", replace: "Find and replace", join: "Join lines", split: "Split into lines", slug: "Make URL slugs", accents: "Replace umlauts and accents", quotes: "Change quotation marks", html: "Remove HTML", extract: "Pick out", wrap: "Wrap long lines" };
const opsDe = { case: "Schreibweise ändern", trim: "Zeilen trimmen", spaces: "Mehrfache Leerzeichen kürzen", emptyLines: "Leere Zeilen entfernen", dedupe: "Doppelte Zeilen entfernen", sort: "Zeilen sortieren", reverse: "Reihenfolge umdrehen", shuffle: "Zeilen mischen", number: "Zeilen nummerieren", wrapEach: "Text vor und nach jeder Zeile", replace: "Suchen und ersetzen", join: "Zeilen verbinden", split: "In Zeilen aufteilen", slug: "URL-Slugs bilden", accents: "Umlaute und Akzente ersetzen", quotes: "Anführungszeichen ändern", html: "HTML entfernen", extract: "Herausziehen", wrap: "Lange Zeilen umbrechen" };
export const S = {
  en: {
    input: "Text", output: "Result", steps: "Steps", stepsHint: "run from top to bottom",
    lines: (n: number) => `${n} ${n === 1 ? "line" : "lines"}`,
    add: "Add a step", noSteps: "No steps yet. Add one below.",
    groups: { shape: "Shape", clean: "Clean up", lines: "Lines", find: "Find" },
    ops: opsEn,
    cases: { upper: "UPPERCASE", lower: "lowercase", title: "Title Case", sentence: "Sentence case", camel: "camelCase", pascal: "PascalCase", snake: "snake_case", kebab: "kebab-case", const: "CONSTANT_CASE" },
    perLine: "Each line on its own", ignoreCase: "Ignore case", asc: "A to Z", desc: "Z to A", numeric: "Numbers by value",
    seed: "Seed", start: "From", sep: "Then", before: "Before", after: "After", find: "Find", with: "Replace", regex: "Regular expression",
    joinWith: "With", splitAt: "At", qStraight: "Straight \" '", qGerman: "German „ “", qEnglish: "English “ ”",
    emails: "E-mail addresses", urls: "Links", numbers: "Numbers", hashtags: "Hashtags", width: "Width",
    up: "Move up", down: "Move down", remove: (n: string) => `Remove step ${n}`,
    useResult: "Use as input", useResultHint: "Continue working on the result",
  },
  de: {
    input: "Text", output: "Ergebnis", steps: "Schritte", stepsHint: "laufen von oben nach unten",
    lines: (n: number) => `${n} ${n === 1 ? "Zeile" : "Zeilen"}`,
    add: "Schritt hinzufügen", noSteps: "Noch keine Schritte. Füge unten einen hinzu.",
    groups: { shape: "Form", clean: "Aufräumen", lines: "Zeilen", find: "Finden" },
    ops: opsDe,
    cases: { upper: "GROSSBUCHSTABEN", lower: "kleinbuchstaben", title: "Jedes Wort Groß", sentence: "Satzanfang groß", camel: "camelCase", pascal: "PascalCase", snake: "snake_case", kebab: "kebab-case", const: "CONSTANT_CASE" },
    perLine: "Jede Zeile für sich", ignoreCase: "Groß und klein egal", asc: "A bis Z", desc: "Z bis A", numeric: "Zahlen nach Wert",
    seed: "Startwert", start: "Ab", sep: "Danach", before: "Davor", after: "Danach", find: "Suchen", with: "Ersetzen", regex: "Regulärer Ausdruck",
    joinWith: "Mit", splitAt: "Bei", qStraight: "Gerade \" '", qGerman: "Deutsch „ “", qEnglish: "Englisch “ ”",
    emails: "E-Mail-Adressen", urls: "Links", numbers: "Zahlen", hashtags: "Hashtags", width: "Breite",
    up: "Nach oben", down: "Nach unten", remove: (n: string) => `Schritt ${n} entfernen`,
    useResult: "Als Eingabe nehmen", useResultHint: "Mit dem Ergebnis weiterarbeiten",
  },
};
