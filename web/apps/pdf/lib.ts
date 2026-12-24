"use client";
import { withoutPhotoData } from "@/lib/photo-meta";
import type { Setup } from "@/apps/scan/read";
import { linesOf } from "./lines";
import type { Scanned } from "./scan-panel";
/** PDF helpers: page count and building output with pdf-lib, thumbnails with pdf.js. */
export type PFile = {
  id: string; name: string; blob: Blob; pages: number;
  /** long side in pixels, if this page was a picture */
  px?: number;
  /** set by the scan: the file before, how to straighten it, and what was read */
  orig?: Blob; setup?: Setup; scan?: Scanned;
};
export type PPage = { fid: string; i: number; rot: number };

export async function pageCount(blob: Blob) {
  const { PDFDocument } = await import("pdf-lib");
  // Encrypted files are refused on purpose: pdf-lib can open them, but copies their pages as garbage.
  return (await PDFDocument.load(await blob.arrayBuffer())).getPageCount();
}

/** An image as a one-page PDF. The long side becomes A4 height (842 pt), the aspect ratio stays. */
export async function imageToPdf(blob: Blob) {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  // Photos lose their place and camera data. Ones that are only turned by such data are drawn upright.
  const clean = await withoutPhotoData(blob);
  let bytes = new Uint8Array(await (clean ?? blob).arrayBuffer());
  let type = clean?.type ?? "";
  if (!clean) {
    const jpg = blob.type === "image/jpeg";
    const bmp = await createImageBitmap(blob);
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    c.getContext("2d")!.drawImage(bmp, 0, 0);
    bytes = new Uint8Array(await (await c.convertToBlob({ type: jpg ? "image/jpeg" : "image/png", quality: 0.92 })).arrayBuffer());
    type = jpg ? "image/jpeg" : "image/png";
  }
  const img = type === "image/png" ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
  const k = 842 / Math.max(img.width, img.height);
  const w = img.width * k, h = img.height * k;
  doc.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
  return { blob: new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" }), px: Math.max(img.width, img.height) };
}

export async function build(files: PFile[], pages: PPage[]) {
  const { PDFDocument, degrees } = await import("pdf-lib");
  const out = await PDFDocument.create();
  out.setProducer("plumari");
  out.setCreator("plumari");
  const docs = new Map<string, Awaited<ReturnType<typeof PDFDocument.load>>>();
  // Copy all pages of a file in one go: shared fonts and images are then stored once, not per page.
  const copied = new Map<string, Awaited<ReturnType<typeof out.copyPages>>[number][]>();
  for (const f of files) {
    const want = pages.filter((p) => p.fid === f.id);
    if (!want.length) continue;
    docs.set(f.id, await PDFDocument.load(await f.blob.arrayBuffer()));
    copied.set(f.id, await out.copyPages(docs.get(f.id)!, want.map((p) => p.i)));
  }
  for (const p of pages) {
    const page = copied.get(p.fid)?.shift();
    if (!page) continue;
    if (p.rot) page.setRotation(degrees((page.getRotation().angle + p.rot) % 360));
    out.addPage(page);
  }
  return new Blob([(await out.save()) as BlobPart], { type: "application/pdf" });
}

/** "1-3, 5, 8-" → page indices (0-based) within n pages. Returns groups for splitting. */
export function parseRanges(src: string, n: number): number[][] | null {
  const groups: number[][] = [];
  for (const part of src.split(/[,;]/).map((x) => x.trim()).filter(Boolean)) {
    const m = /^(\d*)\s*-\s*(\d*)$/.exec(part) ?? /^(\d+)$/.exec(part);
    if (!m) return null;
    const a = m[2] === undefined ? Number(m[1]) : Number(m[1] || 1);
    const b = m[2] === undefined ? Number(m[1]) : Number(m[2] || n);
    if (part === "-" || !a || !b || a > b || b > n) return null;
    groups.push(Array.from({ length: b - a + 1 }, (_, k) => a - 1 + k));
  }
  return groups.length ? groups : null;
}

/** The legacy build also runs in the older WebKit of a Mac with macOS 14, which the desktop app supports. */
type PdfJs = typeof import("pdfjs-dist");
let lib: Promise<PdfJs> | null = null;
const cache = new WeakMap<Blob, Promise<import("pdfjs-dist").PDFDocumentProxy>>();
function pdfjs() {
  lib ??= (import("pdfjs-dist/legacy/build/pdf.mjs") as Promise<PdfJs>).then((m) => {
    m.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
    return m;
  });
  return lib;
}
async function open(blob: Blob) {
  const m = await pdfjs();
  if (!cache.has(blob)) cache.set(blob, blob.arrayBuffer().then((b) => m.getDocument({ data: new Uint8Array(b) }).promise));
  return cache.get(blob)!;
}
/** The document for reading more than a picture of it. Opened once per file. */
export const openPdf = (blob: Blob) => open(blob);
/** With the names of the fonts, which pdf.js only hands out on request. Not kept, it takes more memory. */
export const openWithFonts = async (blob: Blob) => (await pdfjs()).getDocument({ data: new Uint8Array(await blob.arrayBuffer()), fontExtraProperties: true }).promise;
export async function renderThumb(blob: Blob, index: number, canvas: HTMLCanvasElement, width: number) {
  const doc = await open(blob);
  const page = await doc.getPage(index + 1);
  const vp0 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: (width * (window.devicePixelRatio || 1)) / vp0.width });
  canvas.width = vp.width;
  canvas.height = vp.height;
  await page.render({ canvas, viewport: vp }).promise;
}

/** Files embedded in a PDF, for example the XML inside a ZUGFeRD invoice. */
export async function attachments(blob: Blob): Promise<{ name: string; data: Uint8Array }[]> {
  const doc = await open(blob);
  const map = await doc.getAttachments();
  const out: { name: string; data: Uint8Array }[] = [];
  for (const [id, a] of map ?? []) {
    const c = await doc.getAttachmentContent(id);
    const data = c instanceof Uint8Array ? c : (c as unknown as { content?: Uint8Array } | null)?.content;
    if (data) out.push({ name: a.filename ?? id, data });
  }
  return out;
}

/** Printed lines of the first pages, with positions, for reading forms and invoices. */
export async function pdfLines(blob: Blob, maxPages = 6) {
  const doc = await open(blob);
  const out: ReturnType<typeof linesOf> = [];
  for (let i = 1; i <= Math.min(maxPages, doc.numPages); i++) out.push(...linesOf(await (await doc.getPage(i)).getTextContent()));
  return { lines: out, pages: doc.numPages };
}

/** Plain text of the first pages. */
export async function pdfText(blob: Blob, maxPages = 10) {
  const doc = await open(blob);
  let out = "";
  for (let i = 1; i <= Math.min(maxPages, doc.numPages); i++) {
    const c = await (await doc.getPage(i)).getTextContent();
    out += c.items.map((x) => ("str" in x ? x.str + (x.hasEOL ? "\n" : " ") : "")).join("") + "\n";
  }
  return out;
}
