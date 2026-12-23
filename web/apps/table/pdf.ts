/** Everything in a PDF that can become a table: real tables first, then its text section by section. */
import type { PDFDocumentProxy } from "pdfjs-dist";
import { joinLines, lineText, pageTables, tidy, toLines, type Line, type PageData, type Table } from "./pdf-find";
import { readingOrder, sections, textRows, type Names } from "./pdf-text";
import { square } from "./lib";

export type Found = { kind: "table" | "text" | "all"; page: number; pages: number; title: string; grid: string[][]; header: boolean; /** words read from a picture that may be wrong */ low?: string[] };
export type PdfError = "locked" | "broken" | "scan" | "empty";
export class PdfProblem extends Error {
  constructor(readonly why: PdfError) {
    super(why);
  }
}
export const MAX_PAGES = 200;

const hasNumber = (s: string) => /^[-+−–±<>~≈(]?\s?[€$£]?\s?\d/.test(s);
/** The first row names the columns when it is words, and numbers only come below. */
export function isHeader(g: string[][]): boolean {
  const [first, ...rest] = g;
  if (!rest.length || first.filter(Boolean).length < Math.max(1, first.length * 0.5)) return false;
  const nums = (r: string[]) => r.filter(hasNumber).length;
  if (first.every((c) => !hasNumber(c))) return true;
  return nums(first) < first.length / 2 && rest.some((r) => nums(r) > nums(first));
}

/** Page numbers and lines that come back at the same height on other pages. */
function withoutFurniture(pages: PageData[]): PageData[] {
  const key = (l: Line) => `${Math.round(l.y0 / 4)}|${lineText(l.words).replace(/\d+/g, "#")}`;
  const seen = new Map<string, number>();
  const lines = pages.map((p) => toLines(p.words));
  lines.forEach((ls) => new Set(ls.map(key)).forEach((k) => seen.set(k, (seen.get(k) ?? 0) + 1)));
  return pages.map((p, i) => {
    const drop = new Set(
      lines[i]
        .filter((l) => {
          const edge = l.y1 < p.h * 0.1 || l.y0 > p.h * 0.9;
          return edge && ((pages.length > 1 && seen.get(key(l))! >= Math.max(2, pages.length * 0.5)) || /^(?:Seite|Page|S\.)?\s*[-–]?\s*\d{1,4}\s*(?:[-–/]|(?:von|of)\s*\d+)?\s*\d*$/i.test(lineText(l.words)));
        })
        .flatMap((l) => l.words),
    );
    return drop.size ? { ...p, words: p.words.filter((w) => !drop.has(w)) } : p;
  });
}

/** The same table going on over the next page: same columns, nothing in between. */
function carryOn(a: { t: Table; end: number }, b: Table, before: PageData, page: PageData) {
  if (b.page !== a.end + 1 || a.t.ruled !== b.ruled || a.t.raw[0].length !== b.raw[0].length) return false;
  if (a.t.xs.length !== b.xs.length || (b.ruled && a.t.xs.some((x, i) => Math.abs(x - b.xs[i]) > 6))) return false;
  const under = before.words.some((w) => w.y0 > a.t.box.y1 + 4);
  const over = page.words.some((w) => w.y1 < b.box.y0 - 4);
  return !under && !over;
}

export function findAll(data: PageData[], n: Names): Found[] {
  const pages = withoutFurniture(data);
  const tables: { t: Table; end: number }[] = [];
  const free: Line[][] = [];
  for (const [i, p] of pages.entries()) {
    const found = pageTables(p);
    found.forEach((t, k) => {
      const last = tables[tables.length - 1];
      // The end of a page is measured without the table that follows on the next one.
      if (k === 0 && last && carryOn(last, t, { ...pages[i - 1], words: last.end === last.t.page ? pages[i - 1].words : [] }, p)) {
        const again = t.raw[0].join("|") === last.t.raw[0].join("|");
        const raw = [...last.t.raw, ...t.raw.slice(again ? 1 : 0)];
        last.t = { ...last.t, raw, grid: tidy(raw) };
        last.end = t.page;
      } else tables.push({ t, end: t.page });
    });
    free.push(toLines(p.words.filter((w) => !found.some((t) => w.y0 >= t.box.y0 - 2 && w.y1 <= t.box.y1 + 2 && w.x0 >= t.box.x0 - 2 && w.x1 <= t.box.x1 + 2))));
  }
  const out: Found[] = tables.map(({ t, end }) => ({ kind: "table", page: t.page, pages: end - t.page + 1, title: caption(free, t.page - pages[0].n, t), grid: square(t.grid), header: isHeader(t.grid) }));
  const parts = sections(free.map((ls, i) => readingOrder(ls, pages[i].w)));
  const enough = (paras: string[]) => paras.join(" ").length >= 40;
  const texts = parts.filter((s) => s.title && enough(s.paras)).map((s): Found => ({ kind: "text", page: 0, pages: 1, title: s.title, grid: textRows(s.paras, n), header: true }));
  if (texts.length <= 25) out.push(...texts);
  const all = parts.flatMap((s) => s.paras);
  if (enough(all) && texts.length !== 1) out.push({ kind: "all", page: 0, pages: pages.length, title: "", grid: textRows(all, n), header: true });
  return out;
}

/** "Tabelle 3: …" right above or below the table, over several lines too. Its lines are taken out of the running text. */
function caption(free: Line[][], at: number, t: Table): string {
  const lines = free[at] ?? [];
  // Sometimes a heading stands in front: "Daten: Tabelle 1: …".
  const start = (l: Line) => /^(?:\p{L}+:\s+)?((?:Tab(?:elle|\.)|Table)\s*\d.*)/iu.exec(lineText(l.words))?.[1];
  const take = (ls: Line[]) => {
    free[at] = lines.filter((l) => !ls.includes(l));
    return joinLines([start(ls[0])!, ...ls.slice(1).map((l) => lineText(l.words))]);
  };
  const over = lines.filter((l) => l.y1 <= t.box.y0 + 4 && l.x1 > t.box.x0 && l.x0 < t.box.x1);
  const first = over.findLastIndex((l) => start(l));
  const above = first < 0 ? [] : over.slice(first);
  const close = above.every((l, i) => (above[i + 1]?.y0 ?? t.box.y0) - l.y1 < l.h * (i + 1 < above.length ? 0.8 : 3));
  if (above.length && above.length <= 4 && close) return take(above);
  const below = lines.find((l) => l.y0 >= t.box.y1 - 4 && l.y0 - t.box.y1 < l.h * 3 && start(l));
  return below ? take([below]) : "";
}

/** What people most likely came for: the biggest table, else what was observed, else all text. */
export function best(list: Found[]): number {
  const size = (f: Found) => f.grid.length * (f.grid[0]?.length ?? 0);
  const tables = list.map((f, i) => [f, i] as const).filter(([f]) => f.kind === "table" && size(f) >= 6);
  const seen = list.findIndex((f) => f.kind === "text" && /beobacht|messwert|messung|observation|measurement/i.test(f.title));
  if (tables.length) return tables.sort((a, b) => size(b[0]) - size(a[0]))[0][1];
  if (seen >= 0) return seen;
  const all = list.findIndex((f) => f.kind === "all");
  return Math.max(0, all);
}

export async function readPdf(open: () => Promise<PDFDocumentProxy>, n: Names, onPage?: (i: number, of: number) => void): Promise<Found[]> {
  const [{ OPS }, { readPage }] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), import("./pdf-page")]);
  let doc: PDFDocumentProxy;
  try {
    doc = await open();
  } catch (e) {
    throw new PdfProblem((e as Error)?.name === "PasswordException" ? "locked" : "broken");
  }
  const pages: PageData[] = [];
  const count = Math.min(doc.numPages, MAX_PAGES);
  for (let i = 1; i <= count; i++) {
    onPage?.(i, count);
    const page = await doc.getPage(i);
    pages.push(await readPage(page, OPS));
    page.cleanup();
  }
  const bare = pages.filter((p) => p.words.length < 3).length;
  if (bare && bare >= pages.length / 2) throw new PdfProblem("scan");
  return tablesIn(pages, n);
}

/** Does this cell hold the word, as a word of its own? */
export const holds = (cell: string, word: string) => cell.includes(word) && ` ${cell} `.includes(` ${word} `);

export function tablesIn(pages: PageData[], n: Names): Found[] {
  if (pages.reduce((s, p) => s + p.words.length, 0) < 3) throw new PdfProblem("empty");
  const list = findAll(pages, n);
  if (!list.length) throw new PdfProblem("empty");
  const low = pages.flatMap((p) => p.words.filter((w) => w.low).map((w) => w.s));
  if (low.length) for (const f of list) f.low = [...new Set(low)].filter((w) => f.grid.some((r) => r.some((c) => holds(c, w))));
  return list;
}

/** Is there a table on the first pages that is worth offering? */
export async function hasTable(doc: PDFDocumentProxy): Promise<boolean> {
  const [{ OPS }, { readPage }] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), import("./pdf-page")]);
  for (let i = 1; i <= Math.min(3, doc.numPages); i++) {
    const found = pageTables(await readPage(await doc.getPage(i), OPS));
    if (found.some((t) => t.grid.length >= (t.ruled ? 3 : 4) && (t.ruled || t.grid[0].length >= 3))) return true;
  }
  return false;
}
