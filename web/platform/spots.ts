import type { Locale } from "@/lib/i18n";
import { extKind, LABEL, TARGETS, type Kind, type Target } from "@/apps/convert/formats";
import type { Task } from "./areas";

/**
 * Many tools can do more than their name says: "PDFs zusammenfügen" also splits them. A spot is such a
 * function with a name of its own. It stands in no list, only the search knows it, and it opens the tool
 * right there. Only what the tool really does from the first click.
 */
const s = (id: string, tool: string, set: Record<string, unknown>, de: string, en: string, words: string): Task => ({ id: `at-${id}`, text: { de, en }, tool, set, words });

export const SPOTS: Task[] = [
  s("pdf-split", "pdf-merge", { mode: "split" }, "PDF aufteilen", "Split a PDF", "teilen trennen splitten zerlegen einzelne seiten herausholen extrahieren auseinander separate extract pages"),
  s("pdf-pages", "pdf-merge", { mode: "organize" }, "PDF-Seiten drehen, löschen, umsortieren", "Rotate, delete and reorder PDF pages", "seite rotieren herausnehmen entfernen sortieren ordnen reihenfolge tauschen verschieben bearbeiten remove sort arrange edit"),
  s("img-discord", "image-compress", { mode: "compress", goal: "discord" }, "Bild für Discord verkleinern", "Shrink an image for Discord", "foto fotos bilder photo picture 20 mb zu gross nitro hochladen upload"),
  s("img-whatsapp", "image-compress", { mode: "compress", goal: "whatsapp" }, "Bild für WhatsApp verkleinern", "Shrink an image for WhatsApp", "foto fotos bilder photo picture status chat messenger verschicken send"),
  s("img-instagram", "image-compress", { mode: "compress", goal: "instagram" }, "Bild für Instagram verkleinern", "Shrink an image for Instagram", "foto fotos bilder photo picture insta beitrag post 1080"),
  s("img-mail", "image-compress", { mode: "compress", goal: "mail" }, "Bild für E-Mail verkleinern", "Shrink an image for e-mail", "foto fotos bilder photo picture mail anhang attachment verschicken send"),
  s("hash", "base64", { mode: "hash" }, "Hash berechnen", "Work out a hash", "md5 sha sha1 sha256 sha512 pruefsumme checksum hashwert"),
  s("html-code", "base64", { mode: "html" }, "HTML kodieren", "Encode HTML", "entities escape sonderzeichen maskieren dekodieren decode"),
  s("json-types", "json-formatter", { mode: "types" }, "Typen aus JSON erzeugen", "Generate types from JSON", "typescript interface zod schema"),
  s("json-diff", "json-formatter", { mode: "compare" }, "JSON vergleichen", "Compare JSON", "json diff"),
  s("phrase", "password", { mode: "phrase" }, "Passphrase erzeugen", "Make a passphrase", "passwortsatz merken merkbar diceware"),
  s("pin", "password", { mode: "pin" }, "PIN erzeugen", "Make a PIN", "zahlencode geheimzahl code"),
  s("pw-check", "password", { mode: "check" }, "Passwort prüfen", "Check a password", "sicherheit staerke stark sicher testen strength test strong"),
  s("holidays", "date-diff", { mode: "year" }, "Feiertage ansehen", "See public holidays", "feiertag bundesland brueckentage kalender holiday jahr"),
  s("date-add", "date-diff", { mode: "add" }, "Tage zu einem Datum addieren", "Add days to a date", "frist fristen abziehen subtract deadline kuendigungsfrist datum plus wochen monate"),
  s("stamp", "timezone", { mode: "stamp" }, "Unix-Zeitstempel umrechnen", "Convert a Unix timestamp", "timestamp epoch"),
  s("margin", "percentage", { mode: "margin" }, "Marge berechnen", "Work out a margin", "gewinnspanne aufschlag verkaufspreis einkaufspreis markup profit gewinn"),
  s("palette", "color-converter", { mode: "palette" }, "Farbpalette bauen", "Build a colour palette", "harmonie farbschema passende farben scheme"),
  s("photo-colors", "color-converter", { mode: "image" }, "Farben aus einem Bild holen", "Take colours from an image", "pipette foto farbe auslesen picker eyedropper photo"),
  s("stats", "csv-json", { mode: "stats" }, "Tabelle auswerten", "Analyse a table", "statistik summe mittelwert durchschnitt excel csv analysieren analyse diagramm"),
  s("test-data", "lorem", { mode: "data" }, "Testdaten erzeugen", "Make test data", "beispieldaten dummy fake mock adressen"),
  s("blank-image", "lorem", { mode: "image" }, "Platzhalterbild erstellen", "Make a placeholder image", "dummy bild leeres"),
  s("sound", "extract-audio", {}, "Ton aus einem Video holen", "Get the sound out of a video", "audio musik tonspur lied extrahieren herausziehen speichern mp3"),
  s("replace", "regex-tester", { mode: "replace" }, "Suchen und Ersetzen mit Regex", "Find and replace with regex", "regulaere ausdruecke"),
  s("svg-code", "svg-optimizer", { mode: "code" }, "SVG als Code (React, CSS)", "SVG as code (React, CSS)", "jsx component komponente data uri"),
  s("radius", "css-gradient", { mode: "radius" }, "Runde Ecken in CSS", "Rounded corners in CSS", "border radius abrunden ecke"),
  s("temperature", "unit-converter", { mode: "convert", q: "temp", from: "C", to: "F" }, "Temperatur umrechnen", "Convert temperature", "celsius fahrenheit kelvin grad"),
  s("weight", "unit-converter", { mode: "convert", q: "mass", from: "kg", to: "lb" }, "Gewicht umrechnen", "Convert weight", "kilo kilogramm gramm pfund unzen masse"),
  s("physics", "formula-collection", {}, "Geschwindigkeit, Dichte oder Kraft berechnen", "Work out speed, density or force", "ausrechnen formel physik beschleunigung energie druck physics energy"),
  s("speed", "unit-converter", { mode: "convert", q: "speed", from: "kmh", to: "mph" }, "Geschwindigkeit umrechnen", "Convert speed", "kmh mph knoten tempo"),
];

/* From one format into another ---------------------------------------------- */
/** What people call a format when they do not write its ending. */
const CALLED: Record<string, string> = {
  word: "docx", excel: "xlsx", exel: "xlsx", powerpoint: "pptx", markdown: "md", bild: "jpg", bilder: "jpg", foto: "jpg", fotos: "jpg", image: "jpg", images: "jpg", photo: "jpg", photos: "jpg",
  video: "mp4", videos: "mp4", film: "mp4", text: "txt", iphone: "heic", ebook: "epub", audio: "mp3", ton: "mp3", musik: "mp3", folien: "pptx", untertitel: "srt",
};
/** As a goal these are too vague to promise one format. */
const VAGUE = /^(?:bild(?:er)?|fotos?|images?|photos?|videos?|film|iphone|ebook|folien|untertitel|audio|ton|musik)$/;
const NAMES: Record<string, string> = { docx: "Word", xlsx: "Excel", pptx: "PowerPoint", jpeg: "JPG" };
const EXTRA_WORDS = /^(?:umwandeln|umwandlen|wandeln|konvertieren|konvertiere|konverter|convert|converter|converting|machen|mache|make|speichern|save|aendern|change|dateien?|files?|format|von|from|der|die|das|ein|eine|einen|einem|einer|mein|meine|the|my|ich|bitte)$/;
const LINK = /^(?:in|zu|zum|nach|als|to|into|as|2|→|->|=>|>)$/;

export type Turn = { from: string; kind: Kind; to: Target };
/** "heic in jpg", "word zu pdf umwandeln", "mp3 aus video": nothing but two formats and small words. */
export function readTurn(q: string): Turn | null {
  const words = q.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/([a-z])2([a-z])/g, "$1 2 $2").replace(/(→|->|=>)/g, " $1 ").split(/[\s,?!]+|(?<=[a-z])-(?=[a-z])/).map((w) => w.replace(/^\./, "")).filter(Boolean);
  const ends: { word: string; at: number }[] = [];
  let link = false, back = false;
  for (const w of words) {
    if (LINK.test(w)) link = true;
    else if ((w === "aus" || w === "from") && ends.length === 1) back = link = true;
    else if (w === "aus" || EXTRA_WORDS.test(w)) continue;
    else if (extKind(CALLED[w] ?? w)) ends.push({ word: w, at: ends.length });
    else return null;
  }
  // "iPhone-Foto" is one thing, not two.
  if (ends.length === 3 && ends[0].word === "iphone") ends.splice(1, 1);
  if (ends.length !== 2) return null;
  const [a, b] = back ? [ends[1].word, ends[0].word] : [ends[0].word, ends[1].word];
  if (!link && (CALLED[a] || CALLED[b])) return null;
  // "PDF als Bild" can only mean one thing, "Video als Bild" can not.
  if (VAGUE.test(b) && !(CALLED[a] ?? a).match(/^pdf$/)) return null;
  const from = CALLED[a] ?? a;
  const [kind] = extKind(from)!;
  const [, to] = extKind(CALLED[b] ?? b)!;
  return to && TARGETS[kind].includes(to) && extKind(from)![1] !== to ? { from: VAGUE.test(a) && a !== "iphone" ? kind : from, kind, to } : null;
}
const KINDS: Partial<Record<string, { de: string; en: string }>> = { image: { de: "Bild", en: "Image" }, video: { de: "Video", en: "Video" }, slides: { de: "PowerPoint", en: "PowerPoint" }, audio: { de: "Ton", en: "Sound" }, subs: { de: "Untertitel", en: "Subtitles" }, doc: { de: "E-Book", en: "E-book" } };

export function turnTask({ from, kind, to }: Turn): Task {
  const name = (l: Locale) => KINDS[from]?.[l] ?? NAMES[from] ?? (Object.hasOwn(LABEL, from) ? LABEL[from as Target] : from.toUpperCase());
  return { id: `turn-${from}-${kind}-${to}`, text: { de: `${name("de")} in ${LABEL[to]} umwandeln`, en: `Convert ${name("en")} to ${LABEL[to]}` }, tool: "convert-files", set: { to: { [kind]: to } } };
}
/** The task behind an id, as it comes from the quick window. */
export function spotById(id: string): Task | undefined {
  const m = /^turn-(\w+)-([a-z]+)-(\w+)$/.exec(id);
  if (m) return Object.hasOwn(TARGETS, m[2]) && TARGETS[m[2] as Kind].includes(m[3] as Target) ? turnTask({ from: m[1], kind: m[2] as Kind, to: m[3] as Target }) : undefined;
  return SPOTS.find((x) => x.id === id);
}
