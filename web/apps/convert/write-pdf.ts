import type { PDFFont, PDFImage, PDFPage } from "pdf-lib";
import { draw } from "./image";
import type { Block, Doc, Img, Run } from "./doc";
import { ConvertError } from "./formats";
import { widths } from "./write-doc";

/** Sets a document on A4 pages: a plain, readable layout with real text, links and page numbers. */
const W = 595.28, H = 841.89, M = 68, ROOM = W - 2 * M;
const INK = 0.1;
type Piece = { s: string; font: PDFFont; size: number; w: number; r: Run; up: number };
type Line = { pieces: Piece[]; w: number; end: boolean };
/** Signs that look alike, for those the font does not have. */
const ALIKE: Record<string, string> = { "\u2011": "-", "\u2010": "-", "\u2003": " ", "\u2002": " ", "\u2009": " ", "\u202f": " ", "\u00a0": " ", "\u200b": "", "\u00ad": "", "\ufeff": "", "\u2028": "\n", "✓": "√", "✔": "√", "☐": "□", "☑": "■", "➔": "→", "➜": "→", "": "•", "": "▪", "−": "–", "\ufe0f": "", "\u200d": "" };

const load = async (u: URL) => { const r = await fetch(u); if (!r.ok) throw new Error("font"); return r.arrayBuffer(); };
async function fonts(doc: import("pdf-lib").PDFDocument) {
  const [{ default: fontkit }, { StandardFonts }] = await Promise.all([import("@pdf-lib/fontkit"), import("pdf-lib")]);
  doc.registerFontkit(fontkit);
  const files = [new URL("./fonts/LiberationSans-Regular.ttf", import.meta.url), new URL("./fonts/LiberationSans-Bold.ttf", import.meta.url), new URL("./fonts/LiberationSans-Italic.ttf", import.meta.url), new URL("./fonts/LiberationSans-BoldItalic.ttf", import.meta.url)];
  // No ligatures, so that copied text stays the text.
  const f = await Promise.all(files.map(async (u) => doc.embedFont(await load(u), { subset: true, features: { liga: false, clig: false } })));
  return { sans: f, mono: await doc.embedFont(StandardFonts.Courier), has: new Set(f[0].getCharacterSet()) };
}

export async function writePdf(d: Doc, lang: "de" | "en"): Promise<Blob> {
  const { PDFDocument, rgb, PDFName, PDFString } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(d.title);
  doc.setLanguage(lang);
  doc.setProducer("plumari");
  doc.setCreator("plumari");
  const f = await fonts(doc);
  let seen = 0, lost = 0;
  const clean = (s: string) => {
    let out = "";
    for (const c of s.normalize("NFC")) {
      if (/\s/.test(c)) { out += c === "\n" || c === "\t" ? c : " "; continue; }
      if (c < " ") continue;
      seen++;
      const cp = c.codePointAt(0)!;
      if (f.has.has(cp)) { out += c; continue; }
      if (c in ALIKE) { out += ALIKE[c]; continue; }
      const base = [...c.normalize("NFKD")].filter((x) => f.has.has(x.codePointAt(0)!)).join("");
      if (!base) lost++;
      out += base || "□";
    }
    return out;
  };
  const cache = new Map<PDFFont, Map<string, number>>();
  const measure = (font: PDFFont, s: string, size: number) => {
    const m = cache.get(font) ?? new Map<string, number>();
    cache.set(font, m);
    let w = m.get(s);
    if (w === undefined) m.set(s, (w = font.widthOfTextAtSize(s, 1000) / 1000));
    return w * size;
  };
  const LATIN = /^[\x20-\x7e\xa1-\xff]*$/;
  const wrap = (runs: Run[], size: number, room: number): Line[] => {
    const lines: Line[] = [];
    let cur: Piece[] = [], w = 0;
    const push = (end: boolean) => {
      while (cur.length && cur.at(-1)!.s === " ") w -= cur.pop()!.w;
      lines.push({ pieces: cur, w, end });
      cur = [];
      w = 0;
    };
    // Words can consist of several runs: "bold" + "." must not be torn apart.
    let word: Piece[] = [];
    const place = () => {
      const all = word.reduce((a, p) => a + p.w, 0);
      if (w + all > room && cur.length) push(false);
      if (all > room) {
        for (const p of word) {
          let part = "";
          for (const c of p.s) {
            if (w + measure(p.font, part + c, p.size) > room && (part || cur.length)) { if (part) { const pw = measure(p.font, part, p.size); cur.push({ ...p, s: part, w: pw }); w += pw; } push(false); part = ""; }
            part += c;
          }
          if (part) { const pw = measure(p.font, part, p.size); cur.push({ ...p, s: part, w: pw }); w += pw; }
        }
      } else for (const p of word) { cur.push(p); w += p.w; }
      word = [];
    };
    for (const r of runs) {
      const z = r.v ? size * 0.68 : r.code ? size * 0.92 : size;
      const text = clean(r.s);
      const font = r.code && LATIN.test(text.replace(/[\n\t]/g, "")) ? f.mono : f.sans[(r.b ? 1 : 0) + (r.i ? 2 : 0)];
      const up = r.v === "sup" ? size * 0.34 : r.v ? -size * 0.14 : 0;
      for (const t of text.split(/( |\n|\t|(?<=[-–—/])(?=\p{L}))/u)) {
        if (!t) continue;
        if (t === "\n") { place(); push(true); }
        else if (t === " " || t === "\t") { place(); if (cur.length) { const s = t === "\t" ? "    " : " ", sw = measure(font, s, z); cur.push({ s, font, size: z, w: sw, r, up }); w += sw; } }
        else { word.push({ s: t, font, size: z, w: measure(font, t, z), r, up }); if (/[-–—/]$/.test(t)) place(); }
      }
    }
    place();
    if (cur.length || !lines.length) push(true);
    lines.at(-1)!.end = true;
    return lines;
  };

  let page: PDFPage = doc.addPage([W, H]), y = H - M;
  const fresh = () => { page = doc.addPage([W, H]); y = H - M; };
  const need = (h: number) => { if (y - h < M && y < H - M) fresh(); };
  const line = (l: Line, x: number, base: number, room: number, align?: string) => {
    const gaps = l.pieces.filter((p) => p.s === " ").length;
    const wide = align === "justify" && !l.end && gaps > 0 ? Math.min(6, (room - l.w) / gaps) : 0;
    let at = x + (align === "center" ? (room - l.w) / 2 : align === "right" ? room - l.w : 0);
    // Neighbours of one kind are written in one go. That keeps the file small and the text whole.
    for (let i = 0; i < l.pieces.length; ) {
      const p = l.pieces[i], from = at;
      let s = "", w = 0;
      do {
        const q = l.pieces[i];
        s += q.s;
        w += q.w;
        i++;
        if (q.s === " " && wide) { w += wide; break; }
      } while (i < l.pieces.length && l.pieces[i].font === p.font && l.pieces[i].size === p.size && l.pieces[i].r === p.r);
      const color = p.r.href ? rgb(0.02, 0.3, 0.7) : rgb(INK, INK, INK);
      page.drawText(s, { x: from, y: base + p.up, size: p.size, font: p.font, color });
      const rule = (dy: number) => page.drawLine({ start: { x: from, y: base + dy }, end: { x: from + w, y: base + dy }, thickness: 0.6, color });
      if (p.r.u || p.r.href) rule(-1.6);
      if (p.r.x) rule(p.size * 0.28);
      if (p.r.href) {
        const ref = doc.context.register(doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [from, base - 3, from + w, base + p.size], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: PDFString.of(encodeURI(decodeSafe(p.r.href))) } }));
        const list = page.node.Annots();
        if (list) list.push(ref);
        else page.node.set(PDFName.of("Annots"), doc.context.obj([ref]));
      }
      at = from + w;
    }
  };
  const text = (runs: Run[], o: { size?: number; x?: number; room?: number; align?: string; gap?: number; lead?: number } = {}) => {
    const { size = 10.5, x = M, room = ROOM, align, gap = 7, lead = 1.38 } = o, lh = size * lead;
    const lines = wrap(runs, size, room);
    lines.forEach((l, i) => {
      // No single line of a paragraph alone at the foot or head of a page.
      const left = lines.length - i;
      if (y - lh < M || (i === 0 && lines.length > 2 && y - 2 * lh < M) || (left === 2 && lines.length > 3 && y - 2 * lh < M)) if (y < H - M) fresh();
      line(l, x, y - size * 0.95, room, align);
      y -= lh;
    });
    y -= gap;
  };
  const image = async (i: Img): Promise<PDFImage> => {
    if (i.mime === "image/jpeg") try { return await doc.embedJpg(i.data); } catch {}
    if (i.mime === "image/png") try { return await doc.embedPng(i.data); } catch {}
    const c = await draw(new Blob([i.data as BlobPart], { type: i.mime }), i.mime.slice(6));
    return doc.embedPng(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer());
  };
  const table = (b: Extract<Block, { t: "table" }>) => {
    const cols = b.rows[0].length, size = cols > 7 ? 7.5 : cols > 4 ? 8.5 : 9.5, lh = size * 1.3, pad = 4;
    const w = widths(b.rows, ROOM, size * 0.56);
    const total = w.reduce((a, q) => a + q, 0);
    const xs = w.map((_, i) => M + w.slice(0, i).reduce((a, q) => a + q, 0));
    const set = (r: Run[][], head: boolean) => r.map((c, i) => wrap(head ? c.map((q) => ({ ...q, b: true as const })) : c, size, Math.max(8, w[i] - 2 * pad)));
    const grey = rgb(0.62, 0.62, 0.67);
    const put = (cells: Line[][], head: boolean) => {
      let from = 0;
      const all = Math.max(...cells.map((c) => c.length));
      do {
        const can = Math.max(1, Math.floor((y - M - 2 * pad) / lh)), n = Math.min(can, all - from), h = n * lh + 2 * pad;
        if (head) page.drawRectangle({ x: M, y: y - h, width: total, height: h, color: rgb(0.93, 0.93, 0.95) });
        cells.forEach((c, i) => c.slice(from, from + n).forEach((l, k) => line(l, xs[i] + pad, y - pad - size * 0.95 - k * lh, w[i] - 2 * pad)));
        for (const x of [...xs, M + total]) page.drawLine({ start: { x, y }, end: { x, y: y - h }, thickness: 0.5, color: grey });
        for (const q of [y, y - h]) page.drawLine({ start: { x: M, y: q }, end: { x: M + total, y: q }, thickness: 0.5, color: grey });
        y -= h;
        from += n;
        if (from < all) fresh();
      } while (from < all);
    };
    const head = b.header ? set(b.rows[0], true) : null;
    const high = (c: Line[][]) => Math.max(...c.map((l) => l.length)) * lh + 2 * pad;
    if (head) { need(high(head) + lh + 2 * pad); put(head, true); }
    for (const r of b.rows.slice(head ? 1 : 0)) {
      const c = set(r, false), h = high(c);
      if (y - h < M && h < H - 2 * M - (head ? high(head) : 0)) { fresh(); if (head && high(head) < 200) put(head, true); }
      put(c, false);
    }
    y -= 12;
  };

  for (const [i, b] of d.blocks.entries()) {
    if (b.t === "h") {
      const size = [19, 15.5, 13, 11.5, 10.5, 10.5][b.level - 1];
      if (y < H - M) y -= size * 0.7;
      // A heading stays with at least two lines of what follows.
      const next = d.blocks[i + 1];
      need(size * 1.3 * wrap(b.runs, size, ROOM).length + (next?.t === "img" ? Math.min(300, next.img.h) : 38));
      text(b.runs.map((r) => ({ ...r, b: true })), { size, gap: 5, lead: 1.25 });
    } else if (b.t === "p") {
      if (b.quote) text(b.runs.map((r) => ({ ...r, i: true })), { x: M + 20, room: ROOM - 40, align: b.align });
      else text(b.runs, { align: b.align });
    } else if (b.t === "li") {
      const x = M + 6 + b.depth * 18, mark = b.ordered ? `${b.n}.` : b.depth % 2 ? "–" : "•", size = 10.5;
      const lines = wrap(b.runs, size, ROOM - (x - M) - 14).length;
      need(Math.min(lines, 2) * size * 1.38);
      const mw = measure(f.sans[0], mark, size), off = Math.max(14, mw + 4);
      page.drawText(mark, { x, y: y - size * 0.95, size, font: f.sans[0], color: rgb(INK, INK, INK) });
      text(b.runs, { x: x + off, room: ROOM - (x - M) - off, gap: d.blocks[i + 1]?.t === "li" ? 2.5 : 8 });
    } else if (b.t === "pre") {
      for (const l of b.s.split("\n")) text([{ s: l.replace(/^ +/, (m) => "\u2007".repeat(m.length)) || " ", code: true }], { size: 9, gap: 0, lead: 1.3 });
      y -= 9;
    } else if (b.t === "hr") {
      need(16);
      page.drawLine({ start: { x: M, y: y - 6 }, end: { x: W - M, y: y - 6 }, thickness: 0.6, color: rgb(0.65, 0.65, 0.7) });
      y -= 16;
    } else if (b.t === "page") { if (y < H - M) fresh(); }
    else if (b.t === "table") table(b);
    else {
      const k = Math.min(1, ROOM / b.img.w, (H - 2 * M) / b.img.h), w = b.img.w * k, h = b.img.h * k;
      try {
        const img = await image(b.img);
        need(h);
        page.drawImage(img, { x: M, y: y - h, width: w, height: h });
        y -= h + 10;
      } catch { d.notes.add("pictures"); }
    }
  }
  if (seen > 20 && lost / seen > 0.15) throw new ConvertError("script");
  if (lost) d.notes.add("signs");
  const pages = doc.getPages();
  if (pages.length > 1 && y >= H - M) doc.removePage(pages.length - 1);
  if (doc.getPageCount() > 1) doc.getPages().forEach((p, i) => { const s = String(i + 1); p.drawText(s, { x: (W - measure(f.sans[0], s, 9)) / 2, y: 34, size: 9, font: f.sans[0], color: rgb(0.45, 0.45, 0.5) }); });
  return new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" });
}
const decodeSafe = (u: string) => { try { return decodeURI(u); } catch { return u; } };
