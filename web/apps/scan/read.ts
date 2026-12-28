"use client";
import type { PDFPageProxy } from "pdfjs-dist";
import { openPdf } from "@/apps/pdf/lib";
import { lineText, toLines, type PageData, type Rule } from "@/apps/table/pdf-find";
import { readPage } from "@/apps/table/pdf-page";
import { readingOrder } from "@/apps/table/pdf-text";
import type { Look } from "./clean";
import { prepareSheet, recognise } from "./engine";
import { addText } from "./layer";
import { FULL, type Quad } from "./page-edges";
import { READ_SIDE } from "./prepare";
import type { Stroke } from "./rules";
import { placeIn } from "./straighten";
import { wordsOf } from "./words";
import type { Ready } from "./worker";

/** How a photo becomes a page. Missing corners or looks are worked out from the picture. */
export type Setup = { quad?: Quad; turn?: number; look?: Look };
export type Photo = { /** long side in pixels of the picture inside the PDF */ px: number } & Setup;
export type ReadResult = {
  blob: Blob;
  pages: PageData[];
  /** for a photo: what was used */
  setup?: Required<Setup>;
  words: number;
  /** 0 to 100, how certain the recognition is on average */
  sure: number;
};
/** Long side of the finished page of a photo, about 210 dots per inch for A4. */
const PAGE_SIDE = 2480;
const MAX_PAGES = 200;

const done = new WeakMap<Blob, Promise<ReadResult>>();

/** A page that shows a picture but holds no text. */
export async function isPicture(page: PDFPageProxy, words: number): Promise<boolean> {
  if (words >= 3) return false;
  const [{ OPS }, list] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), page.getOperatorList()]);
  const pics = new Set<number>([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintImageXObjectRepeat, OPS.paintInlineImageXObjectGroup, OPS.paintImageMaskXObjectGroup, OPS.paintImageMaskXObjectRepeat]);
  return list.fnArray.some((f) => pics.has(f));
}

async function picture(page: PDFPageProxy, side: number): Promise<ImageBitmap> {
  const v = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: side / Math.max(v.width, v.height) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  // As for printing: otherwise pdf.js waits for the screen and stands still while the window is covered.
  await page.render({ canvas, viewport: vp, intent: "print" }).promise;
  const b = await createImageBitmap(canvas);
  canvas.width = canvas.height = 0;
  return b;
}

const rulesOf = (lines: Stroke[], k: number): Rule[] =>
  lines.map((s) => {
    const x = ((s.x0 + s.x1) / 2) * k, y = ((s.y0 + s.y1) / 2) * k;
    return s.x1 - s.x0 > s.y1 - s.y0 ? { x0: s.x0 * k, x1: s.x1 * k, y0: y, y1: y } : { x0: x, x1: x, y0: s.y0 * k, y1: s.y1 * k };
  });

type Sheet = { r: Ready; data: PageData; sure: number; slope: number };
/** Rows that still lean a little are levelled, so that their words fall into one line of a table. */
const level = ({ data, slope }: Sheet): PageData => {
  if (Math.abs(slope) < 0.002) return data;
  const drop = (x: number) => (x - data.w / 2) * slope;
  return {
    ...data,
    words: data.words.map((w) => ({ ...w, y0: w.y0 - drop((w.x0 + w.x1) / 2), y1: w.y1 - drop((w.x0 + w.x1) / 2) })),
    rules: data.rules.map((r) => ({ ...r, y0: r.y0 - drop((r.x0 + r.x1) / 2), y1: r.y1 - drop((r.x0 + r.x1) / 2) })),
  };
};
async function readSheet(src: () => Promise<ImageBitmap>, setup: Setup, find: "find" | "lean", n: number, size: (r: Ready) => { w: number; h: number }): Promise<Sheet & { turn: number }> {
  const one = async (turn: number): Promise<Sheet> => {
    const r = await prepareSheet(await src(), { quad: setup.quad ?? find, turn, look: setup.look ?? "auto" }, PAGE_SIDE);
    const { w, h } = size(r), k = Math.max(w, h) / Math.max(r.w, r.h);
    const { words, sure, slope } = r.ink ? wordsOf(await recognise(r.read), k, r.lines) : { words: [], sure: 0, slope: 0 };
    return { r, sure, data: { n, w, h, words, rules: rulesOf(r.lines, k) }, slope };
  };
  const first = await one(setup.turn ?? 0);
  const worth = (s: Sheet) => s.data.words.reduce((a, w) => a + (/[\p{L}\d]{3}/u.test(w.s) ? w.s.length : 0), 0) * (s.sure / 100) ** 2;
  // Hardly anything readable: the picture may lie on its side or stand on its head.
  if (setup.turn !== undefined || !first.r.ink || first.sure >= 68) return { ...first, turn: setup.turn ?? 0 };
  let best = { ...first, turn: 0 };
  for (const turn of first.r.lies ? [1, 3] : [2]) {
    const s = await one(turn);
    if (worth(s) > worth(best) * 1.5) best = { ...s, turn };
    if (best.turn && best.sure >= 75) break;
  }
  return best;
}

/** A photo inside a one-page PDF becomes an upright, clean page with text that can be searched. */
async function readPhoto(blob: Blob, photo: Photo): Promise<ReadResult> {
  const page = await (await openPdf(blob)).getPage(1);
  const src = () => picture(page, Math.min(4200, Math.max(600, photo.px)));
  const s = await readSheet(src, photo, "find", 1, (r) => {
    const k = 842 / Math.max(r.w, r.h);
    return { w: r.w * k, h: r.h * k };
  });
  const { PDFDocument, StandardFonts } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setProducer("plumari");
  doc.setCreator("plumari");
  const bytes = await s.r.page.arrayBuffer();
  const img = s.r.page.type === "image/png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  const { w, h } = s.data;
  const out = doc.addPage([w, h]);
  out.drawImage(img, { x: 0, y: 0, width: w, height: h });
  await addText(doc, out, await doc.embedFont(StandardFonts.Helvetica), s.data.words, (x, y) => [x, h - y]);
  return {
    blob: new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" }),
    pages: [level(s)], words: s.data.words.length, sure: s.sure,
    setup: { quad: s.r.quad, turn: s.turn, look: s.r.look },
  };
}

/** Every page without text gets one; pages keep their look, and pages that hold text stay untouched. */
async function readScan(blob: Blob, onPage?: (i: number, of: number) => void): Promise<ReadResult> {
  const [src, { OPS }, { PDFDocument, StandardFonts }] = await Promise.all([openPdf(blob), import("pdfjs-dist/legacy/build/pdf.mjs"), import("pdf-lib")]);
  const count = Math.min(src.numPages, MAX_PAGES);
  const doc = await PDFDocument.load(await blob.arrayBuffer());
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages: PageData[] = new Array(count);
  let ready = 0, sure = 0, chars = 0, words = 0;
  onPage?.(1, count);
  const work = async (i: number) => {
    const page = await src.getPage(i + 1);
    let data = await readPage(page, OPS);
    if (await isPicture(page, data.words.length)) {
      const vp = page.getViewport({ scale: 1 });
      const s = await readSheet(() => picture(page, READ_SIDE), {}, "lean", i + 1, (r) => {
        const k = Math.max(vp.width, vp.height) / Math.max(r.w, r.h);
        return { w: r.w * k, h: r.h * k };
      });
      const { w, h } = s.data;
      const place = (x: number, y: number): [number, number] => {
        // Back over the quarter turn, then over the lean, then into the coordinates of the PDF.
        const [a, b] = [x / w, y / h];
        const [u, v] = [[a, b], [b, 1 - a], [1 - a, 1 - b], [1 - b, a]][s.turn];
        const p = placeIn(s.r.quad, u, v);
        const [px, py] = vp.convertToPdfPoint(p.x * vp.width, p.y * vp.height);
        return [px, py];
      };
      await addText(doc, doc.getPage(i), font, s.data.words, place);
      const n = s.data.words.reduce((q, x) => q + x.s.length, 0);
      sure += s.sure * n;
      chars += n;
      words += s.data.words.length;
      data = level(s);
    }
    page.cleanup();
    pages[i] = data;
    onPage?.(Math.min(count, ++ready + 1), count);
  };
  // As many at a time as there are readers; the pages come back in their own order.
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(count, 4) }, async () => {
    while (next < count) await work(next++);
  }));
  return { blob: new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" }), pages, words, sure: chars ? sure / chars : 0 };
}

/** Reads a scanned PDF, or a photo that was put into one. The same file is read only once. */
export function readPicture(blob: Blob, photo?: Photo, onPage?: (i: number, of: number) => void): Promise<ReadResult> {
  if (photo) return readPhoto(blob, photo);
  let r = done.get(blob);
  if (!r) {
    r = readScan(blob, onPage);
    done.set(blob, r);
    r.catch(() => done.delete(blob));
  }
  return r;
}

/** All text of a PDF in reading order, line by line, with an empty line between paragraphs and pages. */
export async function plainText(blob: Blob): Promise<string> {
  const [doc, { OPS }] = await Promise.all([openPdf(blob), import("pdfjs-dist/legacy/build/pdf.mjs")]);
  const out: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, MAX_PAGES); i++) out.push(textOf(await readPage(await doc.getPage(i), OPS)));
  return out.filter(Boolean).join("\n\n");
}
export function textOf(p: PageData): string {
  const lines = readingOrder(toLines(p.words), p.w);
  return lines.map((l, i) => {
    const gap = i ? l.y0 - lines[i - 1].y1 : 0;
    return `${gap > l.h * 0.9 ? "\n" : ""}${lineText(l.words)}`;
  }).join("\n");
}
export { FULL };
