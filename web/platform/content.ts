import { appForTool, toolById, toolHref, type CatId } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { looksLikeSources } from "@/apps/write/looks-like-sources";
import { looksLikeTex } from "@/apps/write/looks-like-tex";
import { parseQuantity } from "@/apps/units/parse";
import { looksLikeRows } from "@/apps/table/rows";

/**
 * Content recognition: one registry of content types. Each type knows how to spot itself in a text
 * or a file and which apps can take it next. Smart Paste, dropping files anywhere, the search,
 * and the "next step" bar under results all read from here. Everything runs locally.
 */
type L = { en: string; de: string };
export type Action = { tool: string; mode?: string; label: L };
export type ContentType = {
  id: string;
  cat: CatId;
  /** "That looks like …" */
  name: L;
  /** for several files at once */
  many?: L;
  mime: string;
  actions: Action[];
};
export type Input = { text?: string; file?: { name: string; type: string; size?: number } };
export type Match = { type: ContentType; text?: string; meta?: string };

/** Window event that shows the recognition card for a text, e.g. from the search or sample buttons. */
export const CATCH_EVENT = "plumari:catch";

const a = (tool: string, mode: string | undefined, en: string, de: string): Action => ({ tool, mode, label: { en, de } });

export const TYPES: Record<string, ContentType> = {
  json: {
    id: "json", cat: "dev", name: { en: "JSON", de: "JSON" }, many: { en: "JSON files", de: "JSON-Dateien" }, mime: "application/json",
    actions: [a("json-formatter", "format", "Format and check", "Formatieren und prüfen"), a("csv-json", "edit", "Open as table", "Als Tabelle öffnen"), a("json-formatter", "types", "Generate types", "Typen erzeugen"), a("json-formatter", "query", "Query", "Abfragen")],
  },
  table: {
    id: "table", cat: "files", name: { en: "a table", de: "eine Tabelle" }, many: { en: "tables", de: "Tabellen" }, mime: "text/csv",
    actions: [a("csv-json", "edit", "Edit table", "Tabelle bearbeiten"), a("csv-json", "stats", "Analyse", "Auswerten"), a("csv-json", "convert", "Convert to JSON, SQL, Markdown", "In JSON, SQL, Markdown umwandeln"), a("json-formatter", "format", "Work on it as JSON", "Als JSON bearbeiten"), a("qr-code", "batch", "One QR code per row", "QR-Code pro Zeile"), a("note-calculator", "note", "Add up as a note", "Als Zettel zusammenrechnen")],
  },
  jwt: {
    id: "jwt", cat: "dev", name: { en: "a JWT token", de: "ein JWT-Token" }, mime: "text/plain",
    actions: [a("jwt-decoder", "decode", "Read and check token", "Token lesen und prüfen")],
  },
  color: {
    id: "color", cat: "design", name: { en: "a colour", de: "eine Farbe" }, mime: "text/plain",
    actions: [a("color-converter", "convert", "Convert colour", "Farbe umrechnen"), a("color-converter", "palette", "Build a palette", "Palette bauen"), a("contrast-checker", "contrast", "Check contrast", "Kontrast prüfen")],
  },
  url: {
    id: "url", cat: "everyday", name: { en: "a link", de: "ein Link" }, mime: "text/uri-list",
    actions: [a("qr-code", "create", "Make a QR code", "QR-Code erstellen"), a("url-encode", "url", "Encode or decode", "Kodieren oder dekodieren")],
  },
  base64: {
    id: "base64", cat: "dev", name: { en: "Base64", de: "Base64" }, mime: "text/plain",
    actions: [a("base64", "unwrap", "Unpack every layer", "Alle Schichten entpacken")],
  },
  uuid: {
    id: "uuid", cat: "dev", name: { en: "an ID", de: "eine ID" }, mime: "text/plain",
    actions: [a("uuid", "inspect", "Read version and time", "Version und Zeit auslesen"), a("uuid", "make", "Make more", "Weitere erzeugen")],
  },
  calc: {
    id: "calc", cat: "calc", name: { en: "a calculation", de: "eine Rechenaufgabe" }, mime: "text/plain",
    actions: [a("note-calculator", "note", "Work it out", "Ausrechnen"), a("text-to-table", "edit", "Take over as table", "Als Tabelle übernehmen"), a("word-counter", "count", "Keep as text", "Als Text öffnen")],
  },
  numbers: {
    id: "numbers", cat: "calc", name: { en: "numbers to work with", de: "Zahlen zum Rechnen" }, mime: "text/plain",
    actions: [a("note-calculator", "note", "Calculate with them", "Damit rechnen"), a("word-counter", "count", "Keep as text", "Als Text öffnen")],
  },
  recipe: {
    id: "recipe", cat: "everyday", name: { en: "a recipe", de: "ein Rezept" }, mime: "text/plain",
    actions: [a("unit-converter", "recipe", "Change servings and units", "Portionen und Maße umrechnen"), a("word-counter", "count", "Open as text", "Als Text öffnen")],
  },
  phone: {
    id: "phone", cat: "everyday", name: { en: "a phone number", de: "eine Telefonnummer" }, mime: "text/plain",
    actions: [a("qr-code", "create", "Make a QR code for calling", "QR-Code zum Anrufen")],
  },
  mail: {
    id: "mail", cat: "everyday", name: { en: "an e-mail address", de: "eine E-Mail-Adresse" }, mime: "text/plain",
    actions: [a("qr-code", "create", "Make a QR code for writing", "QR-Code zum Schreiben")],
  },
  /** Only for things people paste on purpose, see detectPaste. */
  short: {
    id: "short", cat: "text", name: { en: "a short text", de: "ein kurzer Text" }, mime: "text/plain",
    actions: [a("qr-code", "create", "Make a QR code", "QR-Code erstellen"), a("word-counter", "count", "Write and count", "Schreiben und zählen"), a("case-converter", "case", "Change case, clean up", "Schreibweise ändern, aufräumen")],
  },
  date: {
    id: "date", cat: "calc", name: { en: "a date", de: "ein Datum" }, mime: "text/plain",
    actions: [a("date-diff", "diff", "Count the days", "Tage zählen"), a("timezone", "stamp", "Read as a timestamp", "Als Zeitstempel lesen")],
  },
  quantity: {
    id: "quantity", cat: "calc", name: { en: "a measurement", de: "ein Maß mit Einheit" }, mime: "text/plain",
    actions: [a("unit-converter", "convert", "Convert", "Umrechnen")],
  },
  regex: {
    id: "regex", cat: "dev", name: { en: "a regular expression", de: "ein regulärer Ausdruck" }, mime: "text/plain",
    actions: [a("regex-tester", "test", "Test the pattern", "Muster testen"), a("regex-tester", "explain", "Explain it", "Erklären lassen"), a("regex-tester", "code", "Use it in code", "Im Code verwenden")],
  },
  timestamp: {
    id: "timestamp", cat: "calc", name: { en: "a Unix timestamp", de: "ein Unix-Zeitstempel" }, mime: "text/plain",
    actions: [a("date-diff", "diff", "Work with dates", "Mit Datum rechnen"), a("timezone", "stamp", "Read the timestamp", "Zeitstempel lesen")],
  },
  svg: {
    id: "svg", cat: "design", name: { en: "SVG", de: "SVG" }, many: { en: "SVG files", de: "SVG-Dateien" }, mime: "image/svg+xml",
    actions: [a("svg-optimizer", "optimize", "Optimise SVG", "SVG optimieren"), a("svg-optimizer", "code", "Use as code", "Als Code verwenden"), a("convert-files", "convert", "Convert", "Umwandeln"), a("favicon-generator", "web", "Make a favicon", "Favicon erstellen")],
  },
  einvoice: {
    id: "einvoice", cat: "files", name: { en: "an e-invoice", de: "eine E-Rechnung" }, many: { en: "e-invoices", de: "E-Rechnungen" }, mime: "application/xml",
    actions: [a("e-invoice", undefined, "Read and check invoice", "Rechnung lesen und prüfen")],
  },
  invoicepdf: {
    id: "invoicepdf", cat: "files", name: { en: "an invoice", de: "eine Rechnung" }, many: { en: "invoices", de: "Rechnungen" }, mime: "application/pdf",
    actions: [a("e-invoice", undefined, "Read and check invoice", "Rechnung lesen und prüfen"), a("pdf-merge", "merge", "Merge", "Zusammenfügen"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")],
  },
  scanpdf: {
    id: "scanpdf", cat: "files", name: { en: "a scan without text", de: "ein Scan ohne Text" }, mime: "application/pdf",
    actions: [a("pdf-scan", "scan", "Recognise text", "Text erkennen"), a("pdf-to-table", "edit", "Take over as table", "Als Tabelle übernehmen"), a("e-invoice", undefined, "Read as invoice", "Als Rechnung lesen"), a("pdf-compress", "shrink", "Make smaller", "Verkleinern"), a("pdf-merge", "merge", "Merge", "Zusammenfügen"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")],
  },
  /** The result of reading a scan or a photo. Only used for the next step. */
  readpdf: {
    id: "readpdf", cat: "files", name: { en: "a PDF", de: "ein PDF" }, mime: "application/pdf",
    actions: [a("pdf-to-table", "edit", "Take over as table", "Als Tabelle übernehmen"), a("e-invoice", undefined, "Read as invoice", "Als Rechnung lesen"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")],
  },
  scanimage: {
    id: "scanimage", cat: "files", name: { en: "a picture with text", de: "ein Bild mit Text" }, many: { en: "pictures with text", de: "Bilder mit Text" }, mime: "image/*",
    actions: [a("pdf-scan", "scan", "Scan and read the text", "Scannen und Text lesen"), a("image-compress", "compress", "Make smaller", "Verkleinern"), a("pdf-to-table", "edit", "Take over as table", "Als Tabelle übernehmen"), a("e-invoice", undefined, "Read as invoice", "Als Rechnung lesen"), a("convert-files", "convert", "Convert", "Umwandeln"), a("pdf-merge", "merge", "Put into a PDF", "Zu einem PDF zusammenfassen"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")],
  },
  tablepdf: {
    id: "tablepdf", cat: "files", name: { en: "a PDF with a table", de: "ein PDF mit einer Tabelle" }, mime: "application/pdf",
    actions: [a("pdf-to-table", "edit", "Take over as table", "Als Tabelle übernehmen"), a("pdf-merge", "merge", "Merge", "Zusammenfügen"), a("pdf-merge", "organize", "Arrange pages", "Seiten ordnen"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")],
  },
  xml: {
    id: "xml", cat: "files", name: { en: "an XML file", de: "eine XML-Datei" }, many: { en: "XML files", de: "XML-Dateien" }, mime: "application/xml",
    actions: [a("e-invoice", undefined, "Read as e-invoice", "Als E-Rechnung lesen"), a("convert-files", "convert", "Convert", "Umwandeln")],
  },
  css: {
    id: "css", cat: "dev", name: { en: "CSS", de: "CSS" }, many: { en: "CSS files", de: "CSS-Dateien" }, mime: "text/css",
    // No mode: the app looks at the code and opens the editor that fits.
    actions: [a("css-gradient", undefined, "Open in the CSS editor", "Im CSS-Editor öffnen"), a("css-formatter", "format", "Format or minify", "Formatieren oder verkleinern")],
  },
  markdown: {
    id: "markdown", cat: "text", name: { en: "Markdown", de: "Markdown" }, many: { en: "Markdown files", de: "Markdown-Dateien" }, mime: "text/markdown",
    actions: [a("word-counter", "count", "Write and preview", "Schreiben und Vorschau"), a("case-converter", "case", "Clean up, sort, change case", "Aufräumen, sortieren, Schreibweise"), a("convert-files", "convert", "Convert", "Umwandeln")],
  },
  sources: {
    id: "sources", cat: "text", name: { en: "a source for your paper", de: "eine Literaturangabe" }, many: { en: "files with sources", de: "Dateien mit Literaturangaben" }, mime: "text/plain",
    actions: [a("citation", "cite", "Cite it", "Quelle zitieren")],
  },
  formula: {
    id: "formula", cat: "text", name: { en: "a LaTeX formula", de: "eine LaTeX-Formel" }, mime: "text/x-tex",
    actions: [a("latex-formula", "formula", "Set the formula", "Formel setzen")],
  },
  /** Plain text in which every line or block is an entry: statements, forms, addresses. */
  rows: {
    id: "rows", cat: "text", name: { en: "text for a table", de: "Text für eine Tabelle" }, mime: "text/plain",
    actions: [a("text-to-table", "edit", "Take over as table", "Als Tabelle übernehmen"), a("anonymize-text", "hide", "Hide personal details", "Anonymisieren"), a("word-counter", "count", "Keep as text", "Als Text öffnen"), a("case-converter", "case", "Clean up, sort, change case", "Aufräumen, sortieren, Schreibweise")],
  },
  text: {
    id: "text", cat: "text", name: { en: "a text", de: "ein Text" }, many: { en: "text files", de: "Textdateien" }, mime: "text/plain",
    actions: [a("word-counter", "count", "Check and edit", "Prüfen und bearbeiten"), a("anonymize-text", "hide", "Hide personal details", "Anonymisieren"), a("text-to-table", "edit", "Take over as table", "Als Tabelle übernehmen"), a("case-converter", "case", "Clean up, sort, change case", "Aufräumen, sortieren, Schreibweise"), a("diff-checker", "diff", "Compare", "Vergleichen"), a("regex-tester", "test", "Search with a pattern", "Mit Muster durchsuchen"), a("convert-files", "convert", "Convert", "Umwandeln")],
  },
  finance: {
    id: "finance", cat: "calc", name: { en: "a loan or savings plan", de: "ein Kredit oder Sparplan" }, mime: "text/plain",
    // No mode: the app reads from the text whether it is a loan or a savings plan.
    actions: [a("loan-calculator", undefined, "Calculate it", "Durchrechnen"), a("anonymize-text", "hide", "Hide personal details", "Anonymisieren")],
  },
  names: {
    id: "names", cat: "everyday", name: { en: "a list", de: "eine Liste" }, mime: "text/plain",
    actions: [a("draw-winners", "draw", "Draw winners", "Auslosen"), a("random-teams", "teams", "Make teams", "Teams bilden"), a("text-to-table", "edit", "Take over as table", "Als Tabelle übernehmen"), a("word-counter", "count", "Check and edit", "Prüfen und bearbeiten"), a("diff-checker", "lists", "Compare with another list", "Mit anderer Liste vergleichen")],
  },
  image: {
    id: "image", cat: "files", name: { en: "an image", de: "ein Bild" }, many: { en: "images", de: "Bilder" }, mime: "image/*",
    actions: [a("image-compress", "compress", "Make smaller", "Verkleinern"), a("convert-files", "convert", "Convert", "Umwandeln"), a("pdf-merge", "merge", "Put into a PDF", "Zu einem PDF zusammenfassen"), a("color-converter", "image", "Take its colours", "Farben übernehmen"), a("favicon-generator", "web", "Make a favicon", "Favicon erstellen"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")],
  },
  pdf: {
    id: "pdf", cat: "files", name: { en: "a PDF", de: "ein PDF" }, many: { en: "PDFs", de: "PDFs" }, mime: "application/pdf",
    actions: [a("pdf-merge", "merge", "Merge", "Zusammenfügen"), a("pdf-compress", "shrink", "Make smaller", "Verkleinern"), a("pdf-to-table", "edit", "Take over as table", "Als Tabelle übernehmen"), a("convert-files", "convert", "Convert", "Umwandeln"), a("pdf-merge", "organize", "Arrange pages", "Seiten ordnen"), a("e-invoice", undefined, "Read as invoice", "Als Rechnung lesen"), a("pdf-merge", "split", "Split", "Aufteilen"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen"), a("format-check", "format", "Check the formatting", "Formatierung prüfen")],
  },
  video: {
    id: "video", cat: "files", name: { en: "a video", de: "ein Video" }, many: { en: "videos", de: "Videos" }, mime: "video/*",
    actions: [a("video-cut", "cut", "Cut", "Schneiden"), a("video-convert", "convert", "Make smaller", "Verkleinern"), a("convert-files", "convert", "Convert", "Umwandeln"), a("extract-audio", "audio", "Extract sound", "Ton herausziehen"), a("video-to-gif", "gif", "Make a GIF", "GIF erstellen"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")],
  },
  audio: {
    id: "audio", cat: "files", name: { en: "a sound file", de: "eine Tondatei" }, many: { en: "sound files", de: "Tondateien" }, mime: "audio/*",
    actions: [a("convert-files", "convert", "Convert", "Umwandeln"), a("video-cut", "cut", "Cut", "Schneiden"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")],
  },
  archive: {
    id: "archive", cat: "files", name: { en: "an archive", de: "ein Archiv" }, many: { en: "archives", de: "Archive" }, mime: "application/zip",
    actions: [a("unzip", "open", "Look inside", "Öffnen und ansehen")],
  },
  word: {
    id: "word", cat: "text", name: { en: "a Word file", de: "eine Word-Datei" }, many: { en: "Word files", de: "Word-Dateien" }, mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    actions: [a("format-check", "format", "Check the formatting", "Formatierung prüfen"), a("convert-files", "convert", "Convert", "Umwandeln"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")],
  },
  /** Pictures, video and sound that only the converter reads for certain. Turned into something common, everything else can take them. */
  photo: { id: "photo", cat: "files", name: { en: "a picture", de: "ein Bild" }, many: { en: "pictures", de: "Bilder" }, mime: "image/*", actions: [a("convert-files", "convert", "Convert", "Umwandeln"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")] },
  film: { id: "film", cat: "files", name: { en: "a video", de: "ein Video" }, many: { en: "videos", de: "Videos" }, mime: "video/*", actions: [a("convert-files", "convert", "Convert", "Umwandeln"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")] },
  sound: { id: "sound", cat: "files", name: { en: "a sound file", de: "eine Tondatei" }, many: { en: "sound files", de: "Tondateien" }, mime: "audio/*", actions: [a("convert-files", "convert", "Convert", "Umwandeln"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")] },
  /** Several kinds at once, see detectFiles. */
  mixed: { id: "mixed", cat: "files", name: { en: "different files", de: "verschiedene Dateien" }, many: { en: "different files", de: "verschiedene Dateien" }, mime: "application/octet-stream", actions: [a("convert-files", "convert", "Convert", "Umwandeln"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")] },
  /** Files whose only use here is another format: e-books, presentations, OpenOffice, subtitles. */
  other: {
    id: "other", cat: "files", name: { en: "a document", de: "ein Dokument" }, many: { en: "documents", de: "Dokumente" }, mime: "application/octet-stream",
    actions: [a("convert-files", "convert", "Convert", "Umwandeln"), a("zip-files", "pack", "Pack into a ZIP", "In ein ZIP packen")],
  },
  sheet: {
    id: "sheet", cat: "files", name: { en: "an Excel sheet", de: "eine Excel-Tabelle" }, many: { en: "Excel sheets", de: "Excel-Tabellen" }, mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    actions: [a("csv-json", "edit", "Edit table", "Tabelle bearbeiten"), a("csv-json", "stats", "Analyse", "Auswerten"), a("convert-files", "convert", "Convert", "Umwandeln")],
  },
};

const COLOR = /^(#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|rgba?\([^)]+\)|hsla?\([^)]+\)|oklch\([^)]+\)|oklab\([^)]+\))$/i;

/** Is this a table? Same number of cells on the first lines for one of the usual delimiters. */
function looksTabular(t: string) {
  const lines = t.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return false;
  // "Bread 3,50": the comma belongs to the number.
  if (lines.every((l) => /^[^,]*\p{L}[^,]*\d,\d{1,2}(?!\d)[^,]*$/u.test(l))) return false;
  if (/^\|.*\|$/.test(lines[0].trim()) && /^\|[\s:|-]+\|?$/.test(lines[1]?.trim() ?? "")) return true;
  return ["\t", ";", ",", "|"].some((d) => {
    const n = lines[0].split(d).length;
    return n >= 2 && lines.slice(0, 8).every((l) => l.split(d).length === n);
  });
}

/** Notes with amounts or sums on most lines: "2 x 3,50 €", "Rent: $1,240", "17:15 - 8:30". */
function looksLikeSums(t: string) {
  if (t.length > 20000 || /[;\t|{}<>]|\p{L},\S/u.test(t)) return false;
  const lines = t.split(/\r?\n/).filter((l) => l.trim());
  const amount = /[€$£]\s?\d|\d\s?(?:€|\$|£|EUR|USD|CHF)(?!\p{L})/u;
  const sum = /(?:\d|\))\s*(?:%|[€$£]|\p{L}{1,3})?\s*(?:[+*/×÷^]|\s[-−–x:]\s)\s*[($€£]?\s*\d/u;
  // A reference such as "12 O 345/21" is no division.
  if (/\d\s\p{Lu}{1,3}\s\d+\/\d/u.test(t)) return false;
  // Dates, phone numbers and paths have slashes and dashes too, so whole prose lines do not count.
  const hits = lines.filter((l) => l.length < 90 && !/\w\/\w*\/|^\+\d/.test(l) && (sum.test(l) || (amount.test(l) && lines.length > 1))).length;
  return hits > 0 && hits / lines.length >= 0.6;
}

/** A short offer: a word for loan or saving, a sum of money and a rate. */
function looksLikeFinance(t: string) {
  return t.length < 1500 && /\b(kredit|darlehen|tilgung|baufinanzierung|sparplan|sparrate|anlegen|loan|mortgage|savings? plan|invest)/i.test(t) && /\d\s?(?:€|EUR|Euro|\$|£|CHF)|[€$£]\s?\d/i.test(t) && /\d\s?(?:%|Prozent|percent)/i.test(t);
}

/** A single declaration, a gradient or whole rules. */
function looksLikeCss(t: string) {
  if (/^(?:(?:repeating-)?(?:linear|radial|conic)-gradient|cubic-bezier)\(.*\);?$/i.test(t)) return true;
  if (/^(?:background(?:-image)?|box-shadow|border-radius|transition(?:-timing-function)?)\s*:\s*[^\n]+;?$/i.test(t)) return true;
  return /^(?:\/\*[\s\S]*?\*\/\s*)?(?:[.#:*@a-z][^{}<>;]*)\{\s*(?:\/\*[\s\S]*?\*\/\s*)?(?:--)?[\w-]+\s*:[^{}]+;?\s*\}/i.test(t) && !/^(?:const|let|var|function|class|interface|type|export|import|if|for)\b/.test(t);
}

const MONTHS = ["jan", "feb", "m[aä]r", "apr", "ma[iy]", "jun", "jul", "aug", "sep", "o[ck]t", "nov", "de[cz]"];
/** "24. Dezember 2026", "24 Dec 2026" and "December 24, 2026" as 2026-12-24. */
function writtenDate(t: string) {
  const x = /^(\d{1,2})(?:\.|st|nd|rd|th)?\s+(\p{L}{3,9})\.?,?\s+(\d{4})$/u.exec(t);
  const y = x ? null : /^(\p{L}{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/u.exec(t);
  const [d, name, year] = x ? [x[1], x[2], x[3]] : y ? [y[2], y[1], y[3]] : [];
  const i = name ? MONTHS.findIndex((m) => new RegExp(`^${m}`, "i").test(name)) : -1;
  return i < 0 ? null : `${year}-${String(i + 1).padStart(2, "0")}-${d!.padStart(2, "0")}`;
}

/** Amounts with a kitchen unit or a plain count on most lines. */
function looksLikeRecipe(t: string) {
  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2 || lines.length > 80 || /[€$£;\t|]/.test(t)) return false;
  const amount = "(?:[-*•]\\s*)?(?:ca\\.?\\s*)?(?:\\d+(?:[.,/]\\d+)?|[½¼¾⅓⅔])(?:\\s*[-–]\\s*\\d+)?\\s*";
  const unit = new RegExp(`^${amount}(?:g|kg|ml|cl|dl|l|EL|TL|Tassen?|Prisen?|Msp\\.?|Pck\\.?|Päckchen|Bund|Zehen?|Dosen?|Becher|cups?|tbsp|tsp|oz|lbs?|pinch|cloves?)\\.?\\s+\\p{L}`, "u");
  const count = new RegExp(`^${amount}\\p{L}`, "u");
  const units = lines.filter((l) => unit.test(l)).length;
  return units >= 2 && lines.filter((l) => count.test(l)).length / lines.length >= 0.5;
}

/** A single price or a column of nothing but numbers. */
function looksLikeNumbers(t: string) {
  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const price = /^(?:[€$£]\s?-?\d[\d.,]*|-?\d[\d.,]*\s?(?:€|EUR|Euro|\$|USD|£|GBP|CHF))$/;
  return lines.length === 1 ? price.test(t) : lines.length <= 5000 && lines.every((l) => price.test(l) || /^-?\d+(?:[.,]\d+)*$/.test(l));
}

/** One short entry per line, as in a list of names or things. */
function looksLikeList(t: string) {
  const lines = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const entry = /^(?:[-*•]\s+|\d{1,3}[.)]\s+)?\p{Lu}[^.!?:;{}<>=#]{0,38}$/u;
  return lines.length >= 3 && lines.filter((l) => entry.test(l) && l.split(/\s+/).length <= 5).length / lines.length >= 0.9;
}

function fromText(raw: string): Match | null {
  const t = raw.trim();
  if (!t) return null;
  const m = (id: string, meta?: string): Match => ({ type: TYPES[id], text: id === "url" ? t : raw, meta });
  if (/^[[{]/.test(t)) {
    try {
      const v = JSON.parse(t);
      const rows = Array.isArray(v) ? v.length : undefined;
      return m("json", rows != null ? `${rows}` : undefined);
    } catch {}
  }
  if (/^<svg[\s>]/i.test(t) || (/^<\?xml/.test(t) && /<svg[\s>]/i.test(t))) return m("svg");
  if (/^(\uFEFF)?<(\?xml|[\w:]*(Invoice|CreditNote|CrossIndustryDocument)\b)/.test(t) && /CrossIndustry(Invoice|Document)\b|oasis:names:specification:ubl:schema:xsd:(Invoice|CreditNote)/.test(t)) return m("einvoice");
  if (looksLikeSources(t)) return m("sources");
  if (looksLikeTex(t)) return m("formula");
  if (/^eyJ[\w-]+\.eyJ[\w-]*\.[\w-]*$/.test(t)) return m("jwt");
  if (COLOR.test(t)) return m("color");
  if (looksLikeCss(t)) return m("css");
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t)) return m("uuid", "UUID");
  // ULID (Crockford Base32, first char at most 7) and MongoDB ObjectId; both carry a time.
  if (/^[0-7][0-9A-HJKMNP-TV-Z]{25}$/.test(t) && /\d/.test(t) && /[A-Z]/.test(t)) return m("uuid", "ULID");
  if (/^[0-9a-f]{24}$/.test(t) && /^6/.test(t)) return m("uuid", "ObjectId");
  if (/^1[5-9]\d{8}(\d{3})?$/.test(t)) return m("timestamp");
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.test(t)) return m("timestamp");
  if (/^\d{4}-\d{2}-\d{2}$|^\d{1,2}\.\d{1,2}\.\d{4}$/.test(t)) return m("date");
  const written = writtenDate(t);
  if (written) return { ...m("date"), text: written };
  if (/^[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}$/i.test(t)) return m("mail");
  if (/^(?:\+|00)[1-9][\d ()/-]{6,20}$|^\(?0[1-9]\d{1,4}\)?[ /-][\d -]{4,14}$/.test(t)) return m("phone");
  if (/^\/.+\/[dgimsuvy]*$/.test(t) && !/\s/.test(t.slice(1, 3)) && /\\[dwsbDWSB.]|[[(^$+*?|]/.test(t.slice(1, t.lastIndexOf("/")))) return m("regex");
  if (parseQuantity(t)) return m("quantity");
  if (/^(https?:\/\/|www\.)\S+$/i.test(t)) return m("url");
  if (looksLikeRecipe(t)) return m("recipe");
  if (looksLikeNumbers(t)) return m("numbers");
  if (/^-?\d+(?:[.,]\d+)?\s?(?:%|Prozent|percent)\s(?:von|of)\s-?\d[\d.,]*\s?[€$£]?$/i.test(t)) return m("calc");
  if (looksLikeFinance(t)) return m("finance");
  if (looksLikeSums(t)) return m("calc");
  if (looksTabular(t)) return m("table");
  if (looksLikeRows(t)) return m("rows");
  if (t.length >= 16 && t.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(t) && /[0-9+/=]/.test(t)) {
    try {
      const dec = atob(t);
      if (/^[\x09\x0a\x0d\x20-\x7e\xa0-\xff]*$/.test(dec)) return m("base64");
    } catch {}
  }
  if (looksLikeList(t)) return m("names");
  const words = (t.match(/\S+/g) || []).length;
  if (/^#{1,6}\s|\n#{1,6}\s|\*\*[^*]+\*\*|\n[-*]\s/.test(t) && words >= 4) return m("markdown");
  if (words >= 12) return m("text");
  return null;
}

function fromFile(f: { name: string; type: string }): Match | null {
  const n = f.name.toLowerCase();
  const ty = f.type;
  const m = (id: string): Match => ({ type: TYPES[id], meta: f.name });
  if (ty === "application/pdf" || n.endsWith(".pdf")) return m("pdf");
  if (ty === "image/svg+xml" || n.endsWith(".svg")) return m("svg");
  if (/xml/.test(ty) && !/officedocument|opendocument/.test(ty) || n.endsWith(".xml")) return m("xml");
  if (/\.(odt|ott|rtf|epub|pptx|ppsx|potx|pptm|ods|srt|vtt|ya?ml|toml)$/.test(n)) return m("other");
  if (/\.(heic|heif|tiff?|psd|tga|jp2)$/.test(n)) return m("photo");
  if (/\.(avi|wmv|flv|mpe?g|3gp|m2ts|vob|ogv)$/.test(n)) return m("film");
  if (/\.(wma|aiff?|amr|ac3|m4b)$/.test(n)) return m("sound");
  if (ty.startsWith("image/") || /\.(png|jpe?g|webp|avif|gif|bmp)$/.test(n)) return m("image");
  if (/wordprocessingml/.test(ty) || /\.(docx|docm|dotx)$/.test(n)) return m("word");
  if (/spreadsheetml|ms-excel/.test(ty) || /\.xls[xm]$/.test(n)) return m("sheet");
  if (ty === "text/css" || n.endsWith(".css")) return m("css");
  if (/csv|tab-separated/.test(ty) || /\.(csv|tsv)$/.test(n)) return m("table");
  if (/json/.test(ty) || n.endsWith(".json")) return m("json");
  if (/\.(bib|ris)$/.test(n)) return m("sources");
  if (n.endsWith(".tex")) return m("text");
  if (/markdown/.test(ty) || /\.(md|markdown)$/.test(n)) return m("markdown");
  if (ty.startsWith("video/") && !/\.tsx?$/.test(n) || /\.(mp4|m4v|mov|webm|mkv)$/.test(n)) return m("video");
  if (ty.startsWith("audio/") || /\.(mp3|wav|m4a|ogg|opus|flac|aac)$/.test(n)) return m("audio");
  if (/^application\/(x-)?(zip|zip-compressed|gzip|tar)$/.test(ty) || /\.(zip|tar|t?gz)$/.test(n)) return m("archive");
  if (ty.startsWith("text/") || n.endsWith(".txt")) return m("text");
  return null;
}

export function detect(input: Input): Match | null {
  if (input.file) return fromFile(input.file);
  return input.text != null ? fromText(input.text) : null;
}

/** For several files: what they have in common, or that they are of different kinds and still can all be converted. */
export function detectFiles(files: { name: string; type: string }[]): Match | null {
  const all = files.map((f) => fromFile(f)), first = all[0] ?? null;
  return all.length > 1 && all.every(Boolean) && all.some((m) => m!.type.id !== first!.type.id) ? { type: TYPES.mixed } : first;
}

/**
 * For things people put in on purpose: whatever it is, something can be done with it.
 * The search and open apps use detect(), where "not recognised" is a useful answer.
 */
export function detectPaste(text: string): Match | null {
  return detect({ text }) ?? (text.trim() ? { type: TYPES.short, text: text.trim() } : null);
}

/** Where an action leads and whether the target app can take the content along. */
export function resolve(action: Action, lang: Locale) {
  const tool = toolById(action.tool);
  if (!tool) return null;
  const app = appForTool(action.tool)?.app;
  return { href: toolHref(lang, tool), app: app?.status === "platform" ? app.id : undefined, appName: app?.name[lang] ?? tool.name[lang], toolName: tool.name[lang] };
}

/** Actions for a content type, without the ones that stay in the given app and mode. */
export function nextSteps(typeId: string, from?: { app: string; mode?: string }) {
  const t = TYPES[typeId];
  if (!t) return [];
  // A PDF someone has just put together from pages or photos is no e-invoice, and no table either.
  return t.actions.filter((x) => !from || (appForTool(x.tool)?.app.id !== from.app && !(typeId === "pdf" && (x.tool === "e-invoice" || x.tool === "pdf-to-table"))));
}
