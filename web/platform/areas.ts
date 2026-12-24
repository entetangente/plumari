import { fold, searchTerms, stem, toolById, type Tool } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { FLOW_TEMPLATES } from "./flow-templates";

/**
 * Areas say what plumari is good for in someone's life: a few tasks, in the words of that life, and
 * each opens a tool ready for it. They are a second way in, not a second sorting: tools stay in their
 * family and keep its colour. Only list what really works from the first click.
 */
type L = { en: string; de: string };
export type Task = {
  id: string;
  text: L;
  tool: string;
  /** settings the tool starts with */
  set?: Record<string, unknown>;
  /** a built-in flow (flow-templates.ts) that starts here */
  flow?: string;
  /** what else people type to find it, both languages */
  words?: string;
};
export type Area = { id: string; slug: L; name: L; title: L; moments: { name: L; tasks: Task[] }[]; missing: L };

const t = (id: string, de: string, en: string, tool: string, more: Pick<Task, "set" | "words"> = {}): Task => ({ id, text: { de, en }, tool, ...more });
const f = (id: string, de: string, en: string, flow: string, words = ""): Task => ({ id, text: { de, en }, tool: FLOW_TEMPLATES.find((x) => x.id === flow)!.steps[0].tool, flow, words });

export const AREAS: Area[] = [
  {
    id: "study",
    slug: { de: "studium", en: "study" },
    name: { de: "Studium", en: "Study" },
    title: { de: "plumari fürs Studium", en: "plumari for your studies" },
    moments: [
      {
        name: { de: "Vorlesung und Notizen", en: "Lectures and notes" },
        tasks: [
          t("slides", "Folien aus dem Semester zu einem PDF verbinden", "Join a term's slides into one PDF", "pdf-merge", { words: "vorlesung skript slides script" }),
          t("phototext", "Text aus einem Buch oder Foto holen", "Get the text out of a book or photo", "pdf-scan", { words: "scan ocr texterkennung buchseite kopie abtippen notizen tafel whiteboard abfotografieren book page recognise" }),
          t("formula", "Formeln in LaTeX schreiben und in Word einfügen", "Write formulas in LaTeX and put them into Word", "latex-formula", { words: "gleichung mathe physik chemie equation math" }),
        ],
      },
      {
        name: { de: "Hausarbeit", en: "Papers" },
        tasks: [
          t("format", "Formatierung nach den Vorgaben prüfen", "Check the formatting against your guide", "format-check", { words: "formatvorlage leitfaden richtlinien seitenrand zeilenabstand blocksatz seminararbeit bachelorarbeit abgabe word margins spacing essay thesis" }),
          t("sources", "Quellen richtig angeben", "Cite your sources", "citation", { words: "literaturverzeichnis bachelorarbeit thesis references" }),
          t("academic", "Prüfen, ob ein Text wissenschaftlich klingt", "Check whether a text sounds academic", "academic-style", { words: "wissenschaftlicher wissenschaftliches schreiben schreibstil stil fachsprache fachwoerter fachbegriffe umgangssprache bachelorarbeit academic writing style jargon informal thesis" }),
        ],
      },
      {
        name: { de: "Prüfungen", en: "Exams" },
        tasks: [
          t("grades", "Notenschnitt berechnen, mit ECTS", "Work out your average, with ECTS", "grade-calculator", { words: "pruefung klausur exam" }),
          t("rounds", "In Runden lernen, mit Pausen", "Study in rounds, with breaks", "study-timer", { words: "pruefung klausur konzentration focus exam" }),
          t("until", "Tage bis zur Prüfung zählen", "Count the days until the exam", "date-diff", { words: "klausur abgabe frist deadline" }),
        ],
      },
      {
        name: { de: "Labor und Gruppenarbeit", en: "Lab and group work" },
        tasks: [
          t("values", "Messwerte und Tabellen aus einem PDF holen", "Get readings and tables out of a PDF", "pdf-to-table", { words: "protokoll labor praktikum lab" }),
          t("groups", "Gruppen auslosen", "Draw groups", "random-teams", { words: "referat aufteilen einteilen" }),
          t("abroad", "Termin mit Leuten in anderen Zeitzonen finden", "Find a time with people in other time zones", "timezone", { set: { mode: "meet" }, words: "auslandssemester erasmus meeting" }),
        ],
      },
    ],
    missing: { de: "Karteikarten fehlen noch.", en: "Flash cards are still missing." },
  },
  {
    id: "office",
    slug: { de: "buero", en: "office" },
    name: { de: "Büro", en: "Office" },
    title: { de: "plumari fürs Büro", en: "plumari for the office" },
    moments: [
      {
        name: { de: "Rechnungen und Preise", en: "Invoices and prices" },
        tasks: [
          f("invoices", "Rechnungen prüfen und als Tabelle speichern", "Check invoices and save them as a table", "tpl-invoice-table", "buchhaltung steuer belege accounting"),
          t("tax", "Netto und Brutto umrechnen", "Work out prices with and without tax", "vat", { words: "angebot kalkulation quote" }),
          t("discount", "Rabatt ausrechnen", "Work out a discount", "percentage", { set: { mode: "discount" }, words: "skonto nachlass prozente sale" }),
        ],
      },
      {
        name: { de: "Unterlagen", en: "Documents" },
        tasks: [
          t("small", "Ein PDF klein genug für die E-Mail machen", "Make a PDF small enough for e-mail", "pdf-compress", { words: "anhang attachment zu gross" }),
          f("locked", "Vertrauliches mit Passwort verschicken", "Send confidential files with a password", "tpl-locked-documents", "bewerbung ausweis vertrag schuetzen application contract"),
          f("ask", "Eine KI fragen, ohne Namen preiszugeben", "Ask an AI without giving names away", "tpl-ask-ai", "chatgpt claude datenschutz anonym privacy"),
        ],
      },
      {
        name: { de: "Listen", en: "Lists" },
        tasks: [
          t("clean", "Doppelte Zeilen aus einer Liste entfernen", "Remove duplicate rows from a list", "csv-json", { set: { mode: "clean" }, words: "excel dubletten bereinigen aufraeumen dedupe" }),
          t("lists", "Zwei Listen vergleichen und sehen, was fehlt", "Compare two lists and see what is missing", "diff-checker", { set: { mode: "lists" }, words: "abgleichen abgleich excel match" }),
          f("labels", "Etiketten mit QR-Code aus einer Tabelle drucken", "Print QR labels from a table", "tpl-qr-labels", "inventar lager regal inventory"),
        ],
      },
      {
        name: { de: "Termine", en: "Dates" },
        tasks: [
          t("workdays", "Arbeitstage zwischen zwei Terminen zählen", "Count the working days between two dates", "date-diff", { words: "urlaub frist projekt vacation deadline" }),
          t("meeting", "Besprechung über Zeitzonen hinweg planen", "Plan a meeting across time zones", "timezone", { set: { mode: "meet" }, words: "meeting call termin" }),
        ],
      },
    ],
    missing: { de: "PDFs unterschreiben und Arbeitszeiten zusammenrechnen fehlen noch.", en: "Signing PDFs and adding up working hours are still missing." },
  },
  {
    id: "home",
    slug: { de: "zuhause", en: "home" },
    name: { de: "Zuhause", en: "Home" },
    title: { de: "plumari für zuhause", en: "plumari for home" },
    moments: [
      {
        name: { de: "Fotos und Videos", en: "Photos and videos" },
        tasks: [
          t("photos", "Fotos kleiner machen und den Aufnahmeort entfernen", "Make photos smaller and remove where they were taken", "image-compress", { words: "gps standort verschicken teilen location" }),
          t("clip", "Ein Video auf 16 MB bringen, zum Verschicken", "Fit a video into 16 MB to send it", "video-convert", { set: { maxMb: 16 }, words: "whatsapp chat messenger zu gross" }),
          f("receipts", "Belege abfotografieren und als ein PDF ablegen", "Photograph receipts and keep them as one PDF", "tpl-photos-pdf", "quittung kassenzettel garantie steuererklaerung"),
        ],
      },
      {
        name: { de: "Gäste und Spiele", en: "Guests and games" },
        tasks: [
          t("wifi", "WLAN für Gäste als QR-Code", "Wi-Fi for guests as a QR code", "qr-code", { set: { mode: "create", kind: "wifi" }, words: "wlan wifi internet passwort besuch" }),
          t("draw", "Auslosen, wer dran ist", "Draw whose turn it is", "draw-winners", { words: "los spiel wer faengt an losen" }),
          t("dice", "Würfeln oder eine Münze werfen", "Roll dice or flip a coin", "dice-roller", { words: "spieleabend brettspiel board game" }),
        ],
      },
      {
        name: { de: "Geld", en: "Money" },
        tasks: [
          t("loan", "Kredit und Raten vergleichen", "Compare loans and payments", "loan-calculator", { words: "auto haus finanzierung baufinanzierung car mortgage" }),
          t("save", "Ausrechnen, wie lange du für etwas sparst", "Work out how long you save for something", "savings-calculator", { set: { mode: "save", save: { solve: "years" } }, words: "sparen urlaub ziel goal" }),
        ],
      },
      {
        name: { de: "Küche und Haushalt", en: "Kitchen and household" },
        tasks: [
          t("recipe", "Ein Rezept auf mehr Portionen umrechnen", "Scale a recipe to more servings", "unit-converter", { set: { mode: "recipe" }, words: "kochen backen personen cooking baking" }),
          t("password", "Ein sicheres Passwort erstellen", "Create a strong password", "password", { words: "konto account sicher" }),
        ],
      },
    ],
    missing: { de: "Kosten in der Gruppe teilen fehlt noch.", en: "Splitting costs in a group is still missing." },
  },
];

export const areaBySlug = (slug: string) => AREAS.find((a) => a.slug.de === slug || a.slug.en === slug);
export const taskTool = (x: Task): Tool => toolById(x.tool)!;

const ALL = AREAS.flatMap((a) => a.moments.flatMap((m) => m.tasks.map((task) => ({ task, area: a }))));

/**
 * Tasks that fit every word, at most three. `have` are the tools shown anyway: a task that would only
 * open one of them says nothing new and is left out.
 */
export function searchTasks(q: string, lang: Locale, have: Tool[] = []) {
  const terms = searchTerms(q).filter((x) => x.length > 2);
  if (!terms.length || terms.length !== searchTerms(q).length) return [];
  const seen = new Set<string>();
  return ALL.map(({ task, area }) => {
    const text = ` ${fold(task.text[lang])}`;
    const all = `${text} ${fold(task.words ?? "")} ${fold(area.name[lang])}`;
    const fits = terms.map((x) => (text.includes(` ${x}`) ? 3 : all.includes(` ${x}`) ? 2 : x.length > 4 && all.includes(` ${stem(x)}`) ? 1 : 0));
    return { task, area, score: fits.every(Boolean) ? fits.reduce<number>((a, b) => a + b, 0) : 0 };
  })
    .filter((x) => x.score && (x.task.set || x.task.flow || !have.some((h) => h.id === x.task.tool)))
    .sort((a, b) => b.score - a.score)
    .filter((x) => {
      const key = `${x.task.tool}${x.task.flow ?? ""}${JSON.stringify(x.task.set ?? "")}`;
      return !seen.has(key) && !!seen.add(key);
    })
    .slice(0, 3);
}

/** Someone who types a tool's name wants that tool, anyone else the task that says it best. */
export const toolLeads = (q: string, lang: Locale, tools: Tool[]) => {
  const first = searchTerms(q)[0] ?? "";
  return !!tools.length && ` ${fold(tools[0].name[lang])}`.includes(` ${first}`);
};
/** "studium" or "büro" means the whole area. */
export const areaByName = (q: string, lang: Locale) => (q.trim().length > 2 ? AREAS.find((a) => fold(a.name[lang]).startsWith(fold(q.trim()))) : undefined);
const TASKS = new Map(ALL.map((x) => [x.task.id, x.task]));
export const taskById = (id: string) => TASKS.get(id);
