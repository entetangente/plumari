import type { L10n } from "@/lib/i18n";
import type { Accent, Home } from "./model";

/** Ready-made setups to start from. They only touch pins, accent and start page. */
export type Starter = { id: string; name: L10n; tools: string[]; accent: Accent; home: Home };
export const STARTERS: Starter[] = [
  { id: "code", name: { en: "Coding", de: "Entwickeln" }, tools: ["json-formatter", "base64", "jwt-decoder", "regex-tester", "uuid", "diff-checker"], accent: "dev", home: { hero: "compact", hidden: ["families", "info"] } },
  { id: "office", name: { en: "Office", de: "Büro" }, tools: ["percentage", "vat", "pdf-merge", "csv-json", "date-diff", "qr-code"], accent: "calc", home: { hero: "compact", hidden: ["info"] } },
  { id: "design", name: { en: "Design", de: "Gestalten" }, tools: ["color-converter", "contrast-checker", "svg-optimizer", "image-compress", "image-convert", "lorem"], accent: "design", home: { hero: "compact", hidden: ["info"] } },
  { id: "study", name: { en: "Studies and writing", de: "Studium und Schreiben" }, tools: ["word-counter", "diff-checker", "case-converter", "pdf-merge", "unit-converter", "timezone"], accent: "text", home: { hero: "compact", hidden: ["info"] } },
];
