import { appForTool, toolsInCat, TOOLS, type CatId, type Tool } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { HOME } from "~/science/subjects";

/**
 * One entry per app. Tools that are tabs of the same app share it, so nothing stands in the menu and
 * again inside the tool. The search still finds each of them by name and opens the right tab.
 */
type L = { de: string; en: string };
const SHARED: Record<string, { name: L; desc: L }> = {
  "dev:encode": { name: { de: "Base64, URL und Hashes", en: "Base64, URL and hashes" }, desc: { de: "Text kodieren, dekodieren und Prüfsummen bilden.", en: "Encode and decode text, and make checksums." } },
  "dev:css": { name: { de: "CSS-Editor", en: "CSS editor" }, desc: { de: "Verläufe, Schatten, Bewegung und Schriftgrößen einstellen und CSS formatieren.", en: "Set gradients, shadows, motion and type sizes, and format CSS." } },
  "calc:percent": { name: { de: "Prozent, MwSt. und Noten", en: "Percent, VAT and grades" }, desc: { de: "Prozente, Mehrwertsteuer, Rabatt, Marge und Notenschnitt ausrechnen.", en: "Work out percentages, VAT, discounts, margins and grades." } },
  "calc:finance": { name: { de: "Kredit und Sparen", en: "Loans and savings" }, desc: { de: "Kredite, Sparpläne und Inflation durchrechnen.", en: "Work through loans, savings plans and inflation." } },
  "files:images": { name: { de: "Bilder bearbeiten", en: "Edit pictures" }, desc: { de: "Bilder verkleinern, umwandeln und skalieren.", en: "Compress, convert and resize pictures." } },
  "files:pdf": { name: { de: "PDFs bearbeiten", en: "Edit PDFs" }, desc: { de: "PDFs zusammenfügen, teilen, ordnen und verkleinern.", en: "Join, split, sort and compress PDFs." } },
  "files:media": { name: { de: "Videos und Ton", en: "Video and sound" }, desc: { de: "Videos schneiden, umwandeln, als GIF speichern und den Ton herausziehen.", en: "Cut and convert videos, save them as a GIF and extract the sound." } },
  "text:write": { name: { de: "Text schreiben", en: "Write text" }, desc: { de: "Text schreiben, prüfen und kürzen, mit eigenen Regeln, Quellen und Formeln.", en: "Write, check and shorten text, with your own rules, sources and formulas." } },
  science: { name: { de: "Wissenschaftsmodus", en: "Academic mode" }, desc: { de: "Formeln, Reaktionen und Einheiten nach Fächern, dazu Arbeiten schreiben und prüfen.", en: "Formulas, reactions and units by subject, and writing and checking papers." } },
  "design:color": { name: { de: "Farben und Kontrast", en: "Colours and contrast" }, desc: { de: "Farben umrechnen, Paletten bauen und Kontraste prüfen.", en: "Convert colours, build palettes and check contrast." } },
  "design:icon": { name: { de: "Favicon und App-Icons", en: "Favicon and app icons" }, desc: { de: "Icons für Websites und Apps in allen Größen erstellen.", en: "Make icons for websites and apps in every size." } },
  "everyday:time": { name: { de: "Zeitzonen und Lerntimer", en: "Time zones and study timer" }, desc: { de: "Uhrzeiten umrechnen, Termine finden und in Runden lernen.", en: "Convert times, find a slot and study in rounds." } },
  "everyday:random": { name: { de: "Auslosen und Würfeln", en: "Draw and roll" }, desc: { de: "Gewinner, Teams und Zahlen auslosen, würfeln oder eine Münze werfen.", en: "Draw winners, teams and numbers, roll dice or flip a coin." } },
};
/**
 * Papers have a mode of their own (src/science) beside the six families, without a colour of their own:
 * the bird has six feathers. Everything in it can also be used on its own in "Text schreiben" (scripts/sync-web.mjs).
 */
const PAPER = "academic-style";
export const isScience = (t: Tool) => t.id === PAPER;
const key = (t: Tool) => (isScience(t) ? "science" : `${t.cat}:${appForTool(t.id)?.app.id}`);
/** The way into each shared app: its first tool in this family. */
const DOOR = new Map<string, string>();
for (const t of TOOLS) {
  const k = key(t);
  if (!SHARED[k] || DOOR.has(k)) continue;
  DOOR.set(k, appForTool(t.id)!.app.entries.find((e) => TOOLS.some((x) => x.id === e.tool && key(x) === k))!.tool);
}
export const SCIENCE = TOOLS.find((t) => t.id === PAPER)!;

/** The tool that stands in the menu for this one. */
export const door = (t: Tool): Tool => TOOLS.find((x) => x.id === DOOR.get(key(t))) ?? t;
export const placeName = (t: Tool, lang: Locale) => SHARED[key(t)]?.name[lang] ?? t.name[lang];
export const placeDesc = (t: Tool, lang: Locale) => SHARED[key(t)]?.desc[lang] ?? t.desc[lang];
export const placesInCat = (c: CatId): Tool[] => [...new Set(toolsInCat(c).filter((t) => !isScience(t) && !HOME[t.id]).map(door))];
