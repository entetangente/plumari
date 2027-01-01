import type { Locale } from "@/lib/i18n";
import type { Flow, Step } from "./flows";

/**
 * Flows that come with plumari: everyday jobs that need several apps. A step with `auto` passes its
 * result on by itself; the others stop where a person has to look or decide, and `task` says what.
 * They are code, not prefs, so they are never synced or stored.
 */
type L = { en: string; de: string };
export type FlowTemplate = {
  id: string;
  name: L;
  /** what you have at the end */
  result: L;
  /** content types (content.ts) for which the recognition card offers this flow */
  takes: string[];
  /** for the file dialog; null when you start with text */
  accept: string | null;
  pick: L;
  steps: (Step & { task: L })[];
};

const PDF_OR_PHOTO = "application/pdf,.pdf,image/png,image/jpeg,image/webp";
const SHEET = ".xlsx,.csv,.tsv,text/csv";
const files: L = { en: "Choose files", de: "Dateien wählen" };
const table: L = { en: "Choose a table", de: "Tabelle wählen" };

export const FLOW_TEMPLATES: FlowTemplate[] = [
  {
    id: "tpl-photos-pdf",
    name: { en: "Photos as one small PDF", de: "Fotos als ein kleines PDF" },
    result: { en: "One small PDF to send. Place and camera data are gone from the photos.", de: "Ein kleines PDF zum Verschicken. Ort und Kameradaten sind aus den Fotos entfernt." },
    takes: ["image"],
    accept: "image/*",
    pick: { en: "Choose photos", de: "Fotos wählen" },
    steps: [
      { tool: "image-compress", app: "images", mode: "compress", auto: true, settings: { goal: "", fmt: "image/jpeg", q: 0.75, resize: "maxw", size: "1800", suffix: "", bg: "#ffffff" }, task: { en: "The photos are being made smaller.", de: "Die Fotos werden verkleinert." } },
      { tool: "pdf-merge", app: "pdf", mode: "organize", task: { en: "Drag the pages into order, then save the PDF.", de: "Zieh die Seiten in die richtige Reihenfolge und speichere das PDF." } },
    ],
  },
  {
    id: "tpl-locked-documents",
    name: { en: "Send documents with a password", de: "Unterlagen mit Passwort verschicken" },
    result: { en: "One encrypted ZIP from PDFs and photos, for example for an ID card or an application.", de: "Eine verschlüsselte ZIP-Datei aus PDFs und Fotos, zum Beispiel für Ausweis oder Bewerbung." },
    takes: ["pdf", "image"],
    accept: PDF_OR_PHOTO,
    pick: files,
    steps: [
      { tool: "pdf-merge", app: "pdf", mode: "organize", task: { en: "Check the order of the pages and remove what nobody else needs to see.", de: "Prüfe die Reihenfolge und entferne Seiten, die niemand sehen muss." } },
      { tool: "zip-files", app: "archive", mode: "pack", settings: { format: "zip" }, task: { en: "Enter a password, then save. Send the password another way than the file.", de: "Gib ein Passwort ein und speichere. Schick das Passwort auf einem anderen Weg als die Datei." } },
    ],
  },
  {
    id: "tpl-invoice-table",
    name: { en: "Check invoices and list them", de: "Rechnungen prüfen und auflisten" },
    result: { en: "A checked table for Excel: one invoice with its items, several as a list.", de: "Eine geprüfte Tabelle für Excel: eine Rechnung mit ihren Positionen, mehrere als Liste." },
    takes: ["einvoice", "invoicepdf", "xml"],
    accept: ".xml,.pdf,application/pdf,text/xml,application/xml",
    pick: { en: "Choose invoices", de: "Rechnungen wählen" },
    steps: [
      { tool: "e-invoice", app: "invoice", task: { en: "Look at the checks. Add more invoices if you want a list.", de: "Sieh dir die Prüfung an. Für eine Liste kannst du weitere Rechnungen hinzufügen." } },
      { tool: "csv-json", app: "table", mode: "edit", task: { en: "Adjust the table and save it as Excel or CSV.", de: "Passe die Tabelle an und speichere sie als Excel oder CSV." } },
    ],
  },
  {
    id: "tpl-raffle",
    name: { en: "Raffle from an Excel list", de: "Verlosung aus einer Excel-Liste" },
    result: { en: "Winners, with a proof that everyone taking part can check.", de: "Gewinner samt Nachweis, den alle Teilnehmenden selbst prüfen können." },
    takes: ["sheet", "table"],
    accept: SHEET,
    pick: table,
    steps: [
      { tool: "csv-json", app: "table", mode: "clean", task: { en: "Remove duplicate rows, so nobody takes part twice.", de: "Entferne doppelte Zeilen, damit niemand zweimal teilnimmt." } },
      { tool: "draw-winners", app: "random", mode: "draw", task: { en: "Choose how many win, then draw.", de: "Lege fest, wie viele gewinnen, und lose aus." } },
    ],
  },
  {
    id: "tpl-qr-labels",
    name: { en: "QR labels from a table", de: "QR-Etiketten aus einer Tabelle" },
    result: { en: "Printable sheets with one labelled QR code per row, for shelves, devices or guests.", de: "Druckbögen mit einem beschrifteten QR-Code pro Zeile, für Regale, Geräte oder Gäste." },
    takes: ["sheet", "table"],
    accept: SHEET,
    pick: table,
    steps: [
      { tool: "csv-json", app: "table", mode: "edit", auto: true, task: { en: "The table is being read.", de: "Die Tabelle wird gelesen." } },
      { tool: "qr-code", app: "qr", mode: "batch", task: { en: "Check the lines, then save the sheet as a PDF.", de: "Prüfe die Zeilen und speichere den Druckbogen als PDF." } },
    ],
  },
  {
    id: "tpl-logo-website",
    name: { en: "Get a logo ready for a website", de: "Logo für die Website vorbereiten" },
    result: { en: "A cleaned-up SVG and every icon size for browsers and phones, with the code to paste.", de: "Ein aufgeräumtes SVG und alle Icon-Größen für Browser und Handy, mit dem Code zum Einfügen." },
    takes: ["svg"],
    accept: ".svg,image/svg+xml",
    pick: { en: "Choose an SVG", de: "SVG wählen" },
    steps: [
      { tool: "svg-optimizer", app: "vector", mode: "optimize", task: { en: "The logo is cleaned up. Save the small SVG here if you need it, then go on.", de: "Das Logo ist aufgeräumt. Speichere hier bei Bedarf das kleine SVG und geh dann weiter." } },
      { tool: "favicon-generator", app: "icon", mode: "web", task: { en: "Check that the icon is visible on light and dark tabs, then save everything.", de: "Prüfe, ob das Icon auf hellen und dunklen Tabs zu sehen ist, und speichere alles." } },
    ],
  },
  {
    id: "tpl-ask-ai",
    name: { en: "Ask an AI without giving names away", de: "KI fragen, ohne Namen preiszugeben" },
    result: { en: "The answer of the chat with the real names put back in.", de: "Die Antwort des Chats, in der wieder die echten Namen stehen." },
    takes: ["text", "pdf"],
    accept: ".pdf,.txt,.md,.eml,application/pdf,text/plain",
    pick: { en: "Choose a letter or text", de: "Brief oder Text wählen" },
    steps: [
      { tool: "anonymize-text", app: "mask", mode: "hide", task: { en: "Read it through and copy the safe text into your chat. Paste the answer under step 2 here, then go on.", de: "Lies den Text durch und kopiere ihn in deinen Chat. Füge die Antwort hier unter „2.“ ein und geh dann weiter." } },
      { tool: "word-counter", app: "write", task: { en: "Finish the text and save it.", de: "Bearbeite den Text zu Ende und speichere ihn." } },
    ],
  },
];

/** Flow names are plain strings, so a template takes the language of the page it is used on. */
const pageLang = (): Locale => (typeof location !== "undefined" && location.pathname.split("/")[1] === "de" ? "de" : "en");
export const asFlow = (t: FlowTemplate, lang: Locale = pageLang()): Flow => ({ v: 1, id: t.id, name: t.name[lang], steps: t.steps, created: 0 });
export const templateFlow = (id: string) => {
  const t = FLOW_TEMPLATES.find((x) => x.id === id);
  return t ? asFlow(t) : null;
};
export const templatesFor = (typeId: string) => FLOW_TEMPLATES.filter((t) => t.takes.includes(typeId)).map((t) => asFlow(t));
