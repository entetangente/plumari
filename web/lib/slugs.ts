import type { Locale } from "./i18n";

/**
 * Public addresses per language. Ids stay the same in code; only the URL changes.
 * A tool without an entry uses its id in both languages, so new tools work right away.
 * If a published slug ever changes, add the old one to OLD_TOOL_SLUGS so links keep working.
 */
type Slug = Record<Locale, string>;

export const CATEGORY_SLUGS: Record<string, Slug> = {
  dev: { en: "dev", de: "dev" },
  calc: { en: "calculate", de: "rechnen" },
  files: { en: "files", de: "dateien" },
  text: { en: "text", de: "text" },
  design: { en: "design", de: "design" },
  everyday: { en: "everyday", de: "alltag" },
};

export const TOOL_SLUGS: Record<string, Slug> = {
  "json-formatter": { en: "json-formatter", de: "json-formatter" },
  base64: { en: "base64", de: "base64" },
  "url-encode": { en: "url-encoder", de: "url-encoder" },
  uuid: { en: "uuid-generator", de: "uuid-generator" },
  "jwt-decoder": { en: "jwt-decoder", de: "jwt-decoder" },
  "regex-tester": { en: "regex-tester", de: "regex-tester" },
  "grade-calculator": { en: "grade-calculator", de: "notenrechner" },
  percentage: { en: "percentage-calculator", de: "prozentrechner" },
  "unit-converter": { en: "unit-converter", de: "einheitenumrechner" },
  "date-diff": { en: "date-difference", de: "tage-berechnen" },
  vat: { en: "vat-calculator", de: "mehrwertsteuer-rechner" },
  "image-compress": { en: "image-compressor", de: "bilder-verkleinern" },
  "convert-files": { en: "convert-files", de: "dateien-umwandeln" },
  "image-convert": { en: "image-converter", de: "bilder-umwandeln" },
  "pdf-merge": { en: "merge-pdf", de: "pdf-zusammenfuegen" },
  "pdf-to-table": { en: "pdf-to-table", de: "pdf-zu-tabelle" },
  "text-to-table": { en: "text-to-table", de: "text-zu-tabelle" },
  "pdf-scan": { en: "scan-and-read-text", de: "scannen-und-text-lesen" },
  "pdf-compress": { en: "compress-pdf", de: "pdf-verkleinern" },
  "csv-json": { en: "csv-to-json", de: "csv-zu-json" },
  "academic-style": { en: "academic-style-checker", de: "wissenschaftlicher-stil" },
  "shorten-text": { en: "shorten-text", de: "text-kuerzen" },
  citation: { en: "citation-generator", de: "zitieren" },
  "format-check": { en: "check-formatting", de: "formatierung-pruefen" },
  "latex-formula": { en: "latex-formula-editor", de: "latex-formeln" },
  "word-counter": { en: "word-counter", de: "woerter-zaehlen" },
  "case-converter": { en: "case-converter", de: "gross-kleinschreibung" },
  "diff-checker": { en: "text-compare", de: "textvergleich" },
  lorem: { en: "lorem-ipsum-generator", de: "lorem-ipsum-generator" },
  "color-converter": { en: "color-converter", de: "farben-umrechnen" },
  "contrast-checker": { en: "contrast-checker", de: "kontrast-pruefen" },
  "svg-optimizer": { en: "svg-optimizer", de: "svg-optimieren" },
  "qr-code": { en: "qr-code-generator", de: "qr-code-generator" },
  password: { en: "password-generator", de: "passwort-generator" },
  "study-timer": { en: "study-timer", de: "lerntimer" },
  timezone: { en: "time-zone-converter", de: "zeitzonenrechner" },
  "note-calculator": { en: "notepad-calculator", de: "notizrechner" },
  "e-invoice": { en: "e-invoice-viewer", de: "e-rechnung-lesen" },
  "anonymize-text": { en: "anonymize-text", de: "text-anonymisieren" },
  "draw-winners": { en: "draw-winners", de: "gewinner-auslosen" },
  "random-teams": { en: "random-teams", de: "teams-auslosen" },
  "random-number": { en: "random-number-generator", de: "zufallszahl" },
  "dice-roller": { en: "dice-roller", de: "wuerfeln" },
  unzip: { en: "open-zip", de: "zip-oeffnen" },
  "zip-files": { en: "create-zip", de: "zip-erstellen" },
  "favicon-generator": { en: "favicon-generator", de: "favicon-generator" },
  "app-icon": { en: "app-icon-generator", de: "app-icon-generator" },
  "css-gradient": { en: "css-gradient-generator", de: "css-farbverlauf" },
  "css-shadow": { en: "css-box-shadow-generator", de: "css-schatten" },
  "css-easing": { en: "css-easing-editor", de: "css-easing-editor" },
  "fluid-type": { en: "fluid-typography", de: "fluide-schriftgroessen" },
  "css-formatter": { en: "css-formatter", de: "css-formatieren" },
  "video-cut": { en: "cut-video", de: "video-schneiden" },
  "video-convert": { en: "convert-video", de: "video-umwandeln" },
  "extract-audio": { en: "extract-audio", de: "ton-herausziehen" },
  "video-to-gif": { en: "video-to-gif", de: "video-zu-gif" },
  calculator: { en: "calculator", de: "taschenrechner" },
  "formula-collection": { en: "formula-collection", de: "formelsammlung" },
  "unit-check": { en: "check-units", de: "einheiten-pruefen" },
  "reaction-equation": { en: "balance-chemical-equations", de: "reaktionsgleichung" },
  constants: { en: "physical-constants", de: "naturkonstanten" },
  "loan-calculator": { en: "loan-calculator", de: "kreditrechner" },
  "savings-calculator": { en: "savings-calculator", de: "sparrechner" },
  "inflation-calculator": { en: "inflation-calculator", de: "inflationsrechner" },
};

/** Retired slug -> tool id. */
export const OLD_TOOL_SLUGS: Record<string, string> = {};

/** Fixed pages. The key is the folder name under app/[lang]. */
export const PAGE_SLUGS = {
  tools: { en: "tools", de: "tools" },
  about: { en: "about", de: "ueber" },
  how: { en: "how-it-works", de: "so-funktioniert-es" },
  data: { en: "data", de: "deine-daten" },
  profile: { en: "profile", de: "profil" },
  privacy: { en: "privacy", de: "datenschutz" },
  imprint: { en: "imprint", de: "impressum" },
} satisfies Record<string, Slug>;

export type PageId = keyof typeof PAGE_SLUGS;
export const pagePath = (id: PageId, lang: Locale) => `/${PAGE_SLUGS[id][lang]}`;
export const pageHref = (lang: Locale, id: PageId) => `/${lang}${pagePath(id, lang)}`;

export const categorySlug = (id: string, lang: Locale) => CATEGORY_SLUGS[id]?.[lang] ?? id;
export const toolSlug = (id: string, lang: Locale) => TOOL_SLUGS[id]?.[lang] ?? id;

const has = (s: Slug, seg: string) => s.en === seg || s.de === seg;
const find = (map: Record<string, Slug>, seg: string) => Object.keys(map).find((k) => k === seg || has(map[k], seg));

export const categoryIdFromSlug = (seg: string) => find(CATEGORY_SLUGS, seg);
/** Accepts the slug of either language, the plain id and retired slugs. */
export const toolIdFromSlug = (seg: string) => find(TOOL_SLUGS, seg) ?? OLD_TOOL_SLUGS[seg] ?? seg;

/**
 * The same page in the given language: "/en/calculate/vat-calculator" -> "/de/rechnen/mehrwertsteuer-rechner".
 * Unknown parts stay as they are and end in the 404 page.
 */
export function localizePath(pathname: string, lang: Locale) {
  const [, , first, second, ...rest] = pathname.split("/");
  if (!first) return `/${lang}`;
  if (!second) {
    const page = find(PAGE_SLUGS, first) as PageId | undefined;
    if (page) return pageHref(lang, page);
  }
  const cat = categoryIdFromSlug(first);
  if (!cat) return ["", lang, first, second, ...rest].filter((x, i) => i === 0 || x).join("/");
  return ["", lang, categorySlug(cat, lang), second && toolSlug(toolIdFromSlug(second), lang), ...rest].filter((x, i) => i === 0 || x).join("/");
}
