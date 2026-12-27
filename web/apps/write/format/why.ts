/**
 * Why a rule cannot be checked. People should learn what stands in the way, and that before they load a
 * language model for nothing. A few topics are known from their words, the rest is what the model says.
 */
const TOPICS = {
  picture: /achse|(?<!\p{L})ax[ei]s(?!\p{L})|dpi(?!\p{L})|auflösung|schwarz-?weiß|graustufen|gr[ae]yscale|(?:abbildung|diagramm|grafik|graphik|bild|plot|figure|chart)\p{L}*(?= ).{0,40}(?:farb(?!stoff)|bunt|colou?r|blau|rot(?!\p{L})|grün|schrift(?:größe|art)|gleich groß|gleich breit)|datenpunkt/iu,
  lines: /(?:senk|waag|hori|verti)\p{L}* (?:linie|strich|line)|(?:gitter|trenn)linie|rahmen(?!bedingung)|(?<!\p{L})borders?(?!\p{L})/iu,
  file: /dateiname|file ?name|datei .{0,20}heißen|dateiformat|file format|\.docx|\.pdf|als pdf|(?<!\p{L})(?:an|in) (?:den|der|das|einem|einen|einer) (?:e-?mail|usb)/iu,
  outside: /(?<!\p{L})unterschr(?:ieben|eiben|ift(?:en)?(?! (?:unter|der|von) (?:abb|tab|bild)))(?!\p{L})|(?<!\p{L})signed|ausgedruckt|(?<!\p{L})gebunden(?!\p{L})|gelocht|geheftet|einseitig|beidseitig|bedruckt|abgegeben|abgabe(?!\p{L})|eingereicht|exemplar|plagiat|selbst verfasst|printed|submitted|(?<!\p{L})bound(?!\p{L})/iu,
  spelling: /rechtschreib|grammati|kommasetzung|zeichensetzung|tippfehler|spelling|punctuation|typos/iu,
  grammar: /präteritum|präsens|perfekt(?!\p{L})|vergangenheit|gegenwart|zeitform|passiv|aktiv(?:form|sätze)|im aktiv|konjunktiv|indikativ|unpersönlich|(?<!\p{L})(?:nomen|substantiv|verb|adjektiv|adverb)\p{L}*(?!\p{L})|(?:past|present) tense|(?:passive|active) voice|(?<!\p{L})(?:nouns?|verbs?|adjectives?)(?!\p{L})/iu,
  style: /umgangssprach|füllw(?:o|ö)rt|colloquial|slang|filler/iu,
  layout: /leerzeile|blank line|schusterjunge|hurenkind|orphan|widow|(?:oben|unten|mitte) auf (?:der|einer|jeder) seite|(?:höchstens|maximal|mindestens|als|at most|at least|than) (?:etwa |ca\. |rund |about )?(?:\d+|\p{L}+) zeilen|(?:kapitel|einleitung|diskussion|fazit|theorie|ergebnis\p{L}*|zusammenfassung|chapter|introduction).{0,40}(?:\d+|halbe|eineinhalb|zwei|drei|vier|fünf|half a|one|two|three|four|five) (?:seiten?|pages?)(?!\p{L})|römisch|roman num/iu,
  chemistry: /ausgeglichen|stöchiometr|oxidationszahl|balanced|stoichiometr/iu,
  meaning: /begründe|nachvollziehbar|kritisch|sinnvoll|verständlich|logisch|sachlich|präzise|überzeug|roter faden|plausib|(?<!\p{L})(?:justif(?:y|ied) (?:the|your|every)|plausible|understandable|convincing|concise)/iu,
  source: /(?:quelle|literatur|source|reference)\p{L}*(?= ).{0,60}(?:verlag|auflage|vorname|erscheinungsort|(?<!\p{L})ort(?!\p{L})|zeitschrift|publisher|edition)|peer.?review/iu,
};
export type Why = keyof typeof TOPICS | "unsure" | "other";
const TEXT: Record<"de" | "en", Record<Why, string>> = {
  de: {
    picture: "Was in einem Bild zu sehen ist (Achsen, Farben, Auflösung), kann plumari nicht erkennen.",
    lines: "Linien und Rahmen liest plumari nicht aus.",
    file: "Name, Art und Versand der Datei prüft plumari nicht, nur was in ihr steht.",
    outside: "Das steht nicht in der Datei: Druck, Unterschrift, Abgabe und Herkunft sieht plumari nicht.",
    spelling: "Rechtschreibung, Grammatik und Kommas prüft plumari nicht. Das kann Word.",
    grammar: "Zeitformen, Aktiv oder Passiv und Wortarten erkennt plumari nicht zuverlässig.",
    style: "Als eigene Regel geht das nicht. Umgangssprache zeigt „Wissenschaftlicher Stil“, Füllwörter zeigt „Kürzen“.",
    layout: "Wo Zeilen und Seiten enden, legt erst Word beim Anzeigen fest. Aus der Datei ist das nicht zu lesen.",
    chemistry: "Ob eine Gleichung chemisch stimmt, kann plumari nicht nachrechnen.",
    source: "Von einer Quelle erkennt plumari Name, Jahr, DOI, Link und Zugriffsdatum, andere Angaben nicht.",
    meaning: "Dafür müsste man den Text verstehen. Das kann plumari nicht zuverlässig.",
    unsure: "plumari hat diese Regel nicht sicher verstanden oder kennt nicht, was sie verlangt. Versuch es mit einfacheren Worten und nur einer Forderung, oder schau selbst nach.",
    other: "Dazu findet plumari in der Datei nichts, was sich prüfen lässt.",
  },
  en: {
    picture: "plumari cannot see what is inside a picture (axes, colours, resolution).",
    lines: "plumari does not read lines and borders.",
    file: "plumari does not check the name, type or delivery of the file, only what is in it.",
    outside: "The file does not show this: plumari cannot see printing, signatures, submission or origin.",
    spelling: "plumari does not check spelling, grammar and commas. Word can do that.",
    grammar: "plumari cannot reliably recognise tenses, active or passive voice and kinds of words.",
    style: "This does not work as a rule of your own. “Academic style” shows colloquial language, “Shorten” shows filler words.",
    layout: "Where lines and pages end is only decided when Word displays the file. The file itself does not say.",
    chemistry: "plumari cannot work out whether an equation is chemically right.",
    source: "Of a source, plumari recognises name, year, DOI, link and access date, but no other details.",
    meaning: "This would need an understanding of the text. plumari cannot do that reliably.",
    unsure: "plumari is not sure what this rule means, or does not know what it asks for. Put it more simply, with only one demand, or look at it yourself.",
    other: "plumari finds nothing in the file that would show this.",
  },
};
export const isWhy = (x: unknown): x is Why => typeof x === "string" && Object.hasOwn(TEXT.de, x);
/** A rule without the examples people put behind it: "… (Fehler: „60°C“)". */
export const bare = (rule: string) => rule.replace(/\s*\((?:fehler|falsch|richtig|beispiele?|bsp\.?|z\.\s?b\.?|zum beispiel|etwa|wie|e\.\s?g\.?|for example|errors?|wrong|right|examples?)(?!\p{L})[^()]*(?:\([^()]*\)[^()]*)*\)/giu, "").replace(/\s+([.,!])/g, "$1").trim();
/** The topic that stands in the way, if the words of the rule already show it. */
export const whyNot = (rule: string): Why | null => ((rule = bare(rule)), Object.keys(TOPICS) as (keyof typeof TOPICS)[]).find((k) => TOPICS[k].test(rule)) ?? null;
export const sayWhy = (why: Why, lang: "de" | "en") => `${TEXT[lang][why]} ${why === "unsure" ? "" : lang === "de" ? "Schau hier bitte selbst nach." : "Please look at it yourself."}`.trim();
