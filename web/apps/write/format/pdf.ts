/** What a PDF shows about its layout. Fonts and sizes are exact, spacing and margins are measured. */
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { openWithFonts } from "@/apps/pdf/lib";
import { pageName } from "./check";
import { MONO, type Model, type Numbers, type Page, type Para, type Run } from "./model";
import { isReferences } from "./rules";

const MAX_PAGES = 300;
const CM = 72 / 2.54;
type Bit = { s: string; x0: number; x1: number; y: number; size: number; font: string; bold: boolean };
type Row = { bits: Bit[]; text: string; x0: number; x1: number; y: number; size: number };
type Sheet = { n: number; w: number; h: number; rows: Row[] };
class PdfFail extends Error {
  constructor(readonly why: "locked" | "broken" | "scan") {
    super(why);
  }
}

/** "Roman" is a style only after a hyphen ("Times-Roman"), otherwise it belongs to the name ("TimesNewRomanPSMT"). */
const STYLE = /(?:[-,]+(?:Bold|Italic|Oblique|Regular|Roman|Medium|Light|Book|Semi|Demi|It|BdIt|Bd)+|[-,\s]*(?:Bold|Italic|Oblique|Regular|Medium|Light|Book|Semi|Demi|It|BdIt|Bd)+)$/;
/** "ABCDEF+TimesNewRomanPS-BoldMT" is Times New Roman. */
export function fontName(raw: string): string {
  let s = raw.replace(/^[A-Z]{6}\+/, "").replace(/(?:PS)?MT$/, "").replace(STYLE, "").replace(/(?:PS)?MT$/, "").replace(/PS$/, "");
  if (/^(?:SF|CM|LM)(?:R|BX|TI|SL|Roman|RM)/.test(s)) return "Computer Modern";
  if (/^NimbusRomNo9L/.test(s)) return "Times New Roman (Nimbus)";
  s = s.replace(/_/g, " ").replace(/([\p{Ll}])(\p{Lu})/gu, "$1 $2").trim();
  return s || raw;
}

async function sheet(page: PDFPageProxy): Promise<Sheet> {
  const vp = page.getViewport({ scale: 1 });
  // The names of the fonts are known once the page has been read for drawing.
  const [text] = await Promise.all([page.getTextContent(), page.getOperatorList()]);
  const names = new Map<string, { name: string; bold: boolean }>();
  const nameOf = (id: string) => {
    let n = names.get(id);
    if (!n) {
      let raw = "";
      try {
        if (page.commonObjs.has(id)) raw = (page.commonObjs.get(id) as { name?: string } | null)?.name ?? "";
      } catch {}
      names.set(id, (n = { name: raw ? fontName(raw) : "", bold: /bold|black|heavy|semibold|BX\d/i.test(raw) }));
    }
    return n;
  };
  const bits: Bit[] = [];
  for (const it of text.items) {
    if (!("str" in it) || !it.str.trim()) continue;
    const [a, b, c, d, e, f] = it.transform as number[];
    const v = vp.transform;
    const x = v[0] * e + v[2] * f + v[4], y = v[1] * e + v[3] * f + v[5];
    if (Math.abs(b) > Math.abs(a) * 0.05) continue; // written sideways
    const font = nameOf(it.fontName);
    bits.push({ s: it.str, x0: x, x1: x + it.width, y, size: Math.round(Math.hypot(c, d) * 10) / 10, font: font.name, bold: font.bold });
  }
  bits.sort((p, q) => p.y - q.y || p.x0 - q.x0);
  const rows: Bit[][] = [];
  for (const b of bits) {
    const last = rows.at(-1);
    // Raised numbers of footnotes belong to their line.
    if (last && Math.abs(last[0].y - b.y) < Math.max(2, Math.max(last[0].size, b.size) * 0.45)) last.push(b);
    else rows.push([b]);
  }
  return {
    n: page.pageNumber, w: vp.width, h: vp.height,
    rows: rows.map((bs) => {
      bs.sort((p, q) => p.x0 - q.x0);
      const main = [...bs].sort((p, q) => q.s.length - p.s.length)[0];
      let t = "";
      bs.forEach((b, i) => (t += (i && b.x0 - bs[i - 1].x1 > b.size * 0.15 && !/\s$/.test(t) ? " " : "") + b.s));
      return { bits: bs, text: t.trim(), x0: bs[0].x0, x1: Math.max(...bs.map((b) => b.x1)), y: main.y, size: main.size };
    }),
  };
}

export async function readPdfModel(file: Blob, lang: "de" | "en"): Promise<Model> {
  let doc: PDFDocumentProxy;
  try {
    doc = await openWithFonts(file);
  } catch (e) {
    throw new PdfFail((e as Error)?.name === "PasswordException" ? "locked" : "broken");
  }
  try {
    return await modelOf(doc, lang);
  } finally {
    void doc.loadingTask.destroy();
  }
}

export async function modelOf(doc: PDFDocumentProxy, lang: "de" | "en"): Promise<Model> {
  const sheets: Sheet[] = [];
  for (let i = 1; i <= Math.min(MAX_PAGES, doc.numPages); i++) {
    const p = await doc.getPage(i);
    sheets.push(await sheet(p));
    p.cleanup();
  }
  if (sheets.filter((s) => s.rows.length < 2).length > sheets.length / 2) throw new PdfFail("scan");
  return toModel(sheets, doc.numPages, lang);
}

const median = (n: number[]) => [...n].sort((a, b) => a - b)[n.length >> 1];

function toModel(sheets: Sheet[], count: number, lang: "de" | "en"): Model {
  // Headers, footers and page numbers: at the edge, and the same or a number on most pages.
  const key = (r: Row) => `${Math.round(r.y / 6)}|${r.text.replace(/\d+/g, "#")}`;
  const seen = new Map<string, number>();
  for (const s of sheets) for (const k of new Set(s.rows.map(key))) seen.set(k, (seen.get(k) ?? 0) + 1);
  const NUMBER = /^(?:Seite|Page|S\.|[-–|])?\s*(?:\d{1,4}|[ivxlc]{1,6})\s*(?:[-–|]|(?:\/|von|of)\s*\d+)?$/i;
  const spots: Numbers["at"][] = [];
  const clean = sheets.map((s) => {
    let num: Row | undefined;
    const rows = s.rows.filter((r) => {
      const edge = r.y < s.h * 0.1 || r.y > s.h * 0.9;
      if (!edge) return true;
      if (NUMBER.test(r.text)) { num ??= r; return false; }
      if (sheets.length > 2 && seen.get(key(r))! >= sheets.length * 0.4) { if (/(?:^|\s)\d{1,4}$|^\d{1,4}\s/.test(r.text)) num ??= r; return false; }
      return true;
    });
    if (num) {
      const b = num.bits.find((x) => /\d|^[ivxlc]+$/i.test(x.s)) ?? num.bits[0];
      const mid = NUMBER.test(num.text) ? (num.x0 + num.x1) / 2 : (b.x0 + b.x1) / 2;
      spots.push(Math.abs(mid - s.w / 2) < s.w * 0.07 ? "center" : mid > s.w / 2 ? "right" : "left");
    }
    return { ...s, rows };
  });
  const sizes = new Map<number, number>();
  for (const s of clean) for (const r of s.rows) sizes.set(r.size, (sizes.get(r.size) ?? 0) + r.text.length);
  const usual = [...sizes].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
  const mono = clean.flatMap((s) => s.rows).reduce((n, r) => n + (MONO.test(r.bits[0].font) ? 1 : -1), 0);
  const monoBody = mono > 0;
  const same = (r: Row) => Math.abs(r.size - usual) < 0.3;

  const paras: Para[] = [];
  const lefts: number[] = [], rights: number[] = [], tops: number[] = [], bottoms: number[] = [];
  let refs = false, split = 0;
  for (const [i, s] of clean.entries()) {
    const chars = s.rows.reduce((n, r) => n + r.text.length, 0);
    const cover = i === 0 && clean.length > 1 && chars < 900;
    const where = pageName(s.n, lang);
    // Entries of a table of contents: a row of dots, or a number at the end below its title.
    const toc = new Set(s.rows.filter((r) => /(?:\.\s?){4,}\s*(?:\d+|[ivxlc]+)$/i.test(r.text)));
    const title = s.rows.findIndex((r) => /^(?:inhaltsverzeichnis|inhalt|gliederung|table of contents|contents)$/i.test(r.text));
    for (let k = title; k >= 0 && k < s.rows.length && (k === title || /\s(?:\d+|[ivxlc]+)$/i.test(s.rows[k].text)); k++) toc.add(s.rows[k]);
    const right = Math.max(0, ...s.rows.filter(same).map((r) => r.x1));
    let block: Row[] = [];
    const flush = () => {
      if (!block.length) return;
      const gaps = block.slice(1).map((r, k) => r.y - block[k].y);
      const full = block.slice(0, -1);
      const runs = new Map<string, Run>();
      for (const r of block) for (const b of r.bits) {
        // Raised numbers are smaller on purpose.
        if (!b.font || (!monoBody && MONO.test(b.font)) || /symbol|math|CMSY|CMMI|dingbats/i.test(b.font) || (b.size < r.size * 0.8 && /^[\d,*]+$/.test(b.s.trim()))) continue;
        const k = `${b.font}|${b.size}`;
        runs.set(k, { font: b.font, size: Math.round(b.size * 2) / 2, n: (runs.get(k)?.n ?? 0) + b.s.trim().length });
      }
      const first = block[0];
      const text = block.map((r) => r.text).join(" ");
      const bold = block.every((r) => r.bits.every((b) => b.bold));
      const heading = text.length < 120 && !/[.;,]$/.test(text) && (first.size > usual * 1.1 || (bold && block.length < 3));
      // Notes stand below the text and are smaller.
      const foot = first.size < usual * 0.95 && first.y > s.h * 0.4 && !s.rows.some((r) => r.y > first.y && same(r));
      if (heading) refs = isReferences(text);
      const kind = cover ? "cover" : toc.has(first) ? "toc" : heading ? "heading" : foot ? "foot" : !same(first) ? "quote" : refs ? "references" : "body";
      const flat = full.filter((r) => Math.abs(r.x1 - right) < 2).length;
      paras.push({
        kind, level: kind === "heading" ? 0 : undefined, text, where, runs: [...runs.values()],
        line: gaps.length ? { times: median(gaps) / first.size } : null,
        // One or two lines can end at the edge by chance.
        align: full.length >= 3 ? (flat >= full.length * 0.6 ? "justify" : "left") : null,
      });
      if (kind === "body") split += full.filter((r) => /\p{L}[-\u00ad‐]$/u.test(r.text)).length;
      block = [];
    };
    for (const r of s.rows) {
      const prev = block.at(-1);
      // Every footnote begins with its number.
      if (prev && ((r.size < usual * 0.95 && /^\d{1,3}\s/.test(r.text)) || toc.has(prev) !== toc.has(r) || Math.abs(prev.size - r.size) > 0.3 || r.y - prev.y > r.size * 2.6 || (block.length > 1 && r.y - prev.y > (block[1].y - block[0].y) * 1.15) || (r.x0 > prev.x0 + 8 && prev.x1 < right - 20))) flush();
      block.push(r);
    }
    flush();
    if (cover) continue;
    const body = s.rows.filter((r) => same(r) && !toc.has(r));
    if (body.length < 5) continue;
    lefts.push(Math.min(...body.map((r) => r.x0)));
    rights.push(s.w - right);
    tops.push(s.rows[0].y - s.rows[0].size * 0.8);
    bottoms.push(s.h - s.rows.at(-1)!.y - s.rows.at(-1)!.size * 0.2);
  }
  const p0 = clean[Math.min(1, clean.length - 1)];
  const pages: Page[] = p0 ? [{ w: p0.w / CM, h: p0.h / CM, ...(lefts.length ? { left: median(lefts) / CM, right: Math.min(...rights) / CM, top: Math.min(...tops) / CM, bottom: Math.min(...bottoms) / CM } : { left: NaN, right: NaN, top: NaN, bottom: NaN }) }] : [];
  const at = spots.length ? [...new Set(spots)].sort((a, b) => spots.filter((x) => x === b).length - spots.filter((x) => x === a).length)[0] : null;
  const numbered = spots.length >= Math.max(1, (clean.length - 2) * 0.6);
  return { from: "pdf", paras, pages, numbers: { there: numbered, at: numbered ? at : null }, hyphen: split >= 3 ? true : null, count };
}
