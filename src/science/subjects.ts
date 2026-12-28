import { Atom, Calculator, Dna, TestTubeDiagonal, type LucideIcon } from "lucide-react";
import type { Locale } from "@/lib/i18n";

/** The science mode sorted by subject. What a subject needs stands in its tabs, what all need stands under "general". */
type L = { de: string; en: string };
export type Tab = "formulas" | "units" | "reaction" | "calculator" | "convert" | "constants";
export type SubjectId = "physics" | "chemistry" | "biology" | "general";
export const SUBJECTS: { id: SubjectId; slug: L; name: L; icon: LucideIcon; tabs: Tab[] }[] = [
  { id: "physics", slug: { de: "physik", en: "physics" }, name: { de: "Physik", en: "Physics" }, icon: Atom, tabs: ["formulas", "units"] },
  { id: "chemistry", slug: { de: "chemie", en: "chemistry" }, name: { de: "Chemie", en: "Chemistry" }, icon: TestTubeDiagonal, tabs: ["reaction", "formulas"] },
  { id: "biology", slug: { de: "biologie", en: "biology" }, name: { de: "Biologie", en: "Biology" }, icon: Dna, tabs: ["formulas"] },
  { id: "general", slug: { de: "allgemein", en: "general" }, name: { de: "Allgemein", en: "General" }, icon: Calculator, tabs: ["calculator", "convert", "constants"] },
];
export const TABS: Record<Tab, L> = {
  formulas: { de: "Formeln", en: "Formulas" },
  units: { de: "Einheiten prüfen", en: "Check units" },
  reaction: { de: "Reaktionsgleichung", en: "Reaction equation" },
  calculator: { de: "Rechner", en: "Calculator" },
  convert: { de: "Einheiten umrechnen", en: "Convert units" },
  constants: { de: "Konstanten", en: "Constants" },
};
const ROOT = { de: "wissenschaft", en: "science" };
export const subjectHref = (lang: Locale, id: SubjectId, tab?: Tab) => `/${lang}/${ROOT[lang]}/${SUBJECTS.find((x) => x.id === id)!.slug[lang]}${tab ? `?tab=${tab}` : ""}`;
export const subjectAt = (first?: string, second?: string) => (first === ROOT.de || first === ROOT.en ? SUBJECTS.find((x) => x.slug.de === second || x.slug.en === second) : undefined);

/** Tools from the search that live in the science mode. The calculator also has a place of its own, everyone needs one. */
export const HOME: Record<string, { id: SubjectId; tab: Tab }> = {
  "formula-collection": { id: "physics", tab: "formulas" },
  "unit-check": { id: "physics", tab: "units" },
  "reaction-equation": { id: "chemistry", tab: "reaction" },
  constants: { id: "general", tab: "constants" },
};
