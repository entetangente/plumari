import type { Fact } from "./facts";

/** What a document looks like, the same for Word files, PDFs and plain text, so one check fits all. */
export type Kind = "body" | "list" | "quote" | "heading" | "title" | "toc" | "caption" | "table" | "foot" | "references" | "cover" | "code";
export type Run = { font: string; size: number; n: number };
export type Line = { times: number } | { pt: number };
export type Para = {
  kind: Kind;
  text: string;
  /** 1 to 9 for headings; 0 for a line that only looks like one */
  level?: number;
  /** the heading it stands under, or the page of a PDF */
  where: string;
  runs: Run[];
  line: Line | null;
  align: "left" | "center" | "right" | "justify" | null;
};
export type Page = { w: number; h: number; top: number; bottom: number; left: number; right: number };
export type Numbers = { there: boolean; at: "left" | "center" | "right" | null };
export type Model = {
  from: "docx" | "pdf" | "text";
  paras: Para[];
  /** page sizes and margins in centimetres, one per section */
  pages: Page[];
  numbers: Numbers | null;
  hyphen: boolean | null;
  /** number of pages; Word files carry the number from the last time they were saved in Word */
  count: number | null;
  /** what freely written rules are checked against, only for Word files */
  facts?: Fact[];
};

/** Fonts whose signs stand for symbols, not for text. */
export const SYMBOLS = /symbol|wingdings|webdings|dingbats|math|emoji/i;
export const MONO = /courier|consolas|menlo|monaco|mono\b|typewriter/i;
const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\d]/gu, "");
/** "TimesNewRomanPSMT" and "Times New Roman" are the same font. */
export const sameFont = (a: string, b: string) => fontKey(a) === fontKey(b);
const fontKey = (s: string) => letters(s).replace(/(?:ps)?mt$/, "").replace(/^times$/, "timesnewroman").replace(/^helveticaneue$/, "helvetica");
export const mainRun = (runs: Run[]): Run | undefined => [...runs].sort((a, b) => b.n - a.n)[0];
