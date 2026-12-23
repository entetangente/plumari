import type { PDFPageProxy } from "pdfjs-dist";
import { withFractions, type PageData, type Rule, type Word } from "./pdf-find";

type M = number[];
const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
/** Numbers of the drawing commands in pdf.js (OPS), and of the steps inside a path (DrawOPS). */
type Ops = Record<"save" | "restore" | "transform" | "paintFormXObjectBegin" | "paintFormXObjectEnd" | "constructPath" | "stroke" | "closeStroke" | "fill" | "eoFill" | "fillStroke" | "eoFillStroke" | "closeFillStroke" | "closeEOFillStroke", number>;
const ARGS = [2, 2, 6, 4, 0];

/** Text and drawn lines of a page, with their places from the top left corner. */
export async function readPage(page: PDFPageProxy, OPS: Ops): Promise<PageData> {
  const vp = page.getViewport({ scale: 1 });
  const [text, list] = await Promise.all([page.getTextContent(), page.getOperatorList()]);
  // Known once the drawing commands are there; only used to spot headings.
  const isBold = (font: string) => {
    try {
      return page.commonObjs.has(font) && /bold|black|heavy|semibold/i.test((page.commonObjs.get(font) as { name?: string } | null)?.name ?? "");
    } catch {
      return false;
    }
  };
  const bold = new Map<string, boolean>();
  const words: Word[] = [];
  for (const it of text.items) {
    if (!("str" in it) || !it.str.trim()) continue;
    const t = mul(vp.transform, it.transform);
    if (t[0] <= 0 || Math.abs(t[1]) > Math.abs(t[0]) * 0.05) continue; // written upwards or slanted
    const h = Math.hypot(t[2], t[3]);
    if (h < 1) continue;
    const per = it.width / it.str.length;
    if (!bold.has(it.fontName)) bold.set(it.fontName, isBold(it.fontName));
    // Split at spaces, because one piece of text can reach over several columns.
    for (const m of it.str.matchAll(/\S+/g)) {
      const x0 = t[4] + m.index * per;
      words.push({ s: m[0], x0, x1: x0 + m[0].length * per, y0: t[5] - h * 0.75, y1: t[5] + h * 0.2, h, bold: bold.get(it.fontName) });
    }
  }
  const rules: Rule[] = [];
  let ctm: M = vp.transform;
  const stack: M[] = [];
  const strokes = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const fills = new Set([OPS.fill, OPS.eoFill]);
  list.fnArray.forEach((fn, i) => {
    const a = list.argsArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore || fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.transform) ctm = mul(ctm, a);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(ctm);
      if (a?.[0]) ctm = mul(ctm, a[0]);
    } else if (fn === OPS.constructPath && a[1]?.[0] && (strokes.has(a[0]) || fills.has(a[0]))) pathRules(a[1][0], ctm, strokes.has(a[0]), rules);
  });
  return withFractions({ n: page.pageNumber, w: vp.width, h: vp.height, words, rules });
}

function pathRules(d: ArrayLike<number>, m: M, stroked: boolean, out: Rule[]) {
  let sub: [number, number][] = [];
  const flush = (closed: boolean) => {
    if (sub.length < 2) return void (sub = []);
    const xs = sub.map((p) => p[0]), ys = sub.map((p) => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    // Many programs draw a line as a very thin filled box.
    if (Math.min(x1 - x0, y1 - y0) <= 2.5) out.push(x1 - x0 >= y1 - y0 ? { x0, x1, y0: (y0 + y1) / 2, y1: (y0 + y1) / 2 } : { x0: (x0 + x1) / 2, x1: (x0 + x1) / 2, y0, y1 });
    else if (stroked)
      (closed ? [...sub, sub[0]] : sub).forEach((p, i, a) => {
        const q = a[i + 1];
        if (q && (Math.abs(p[0] - q[0]) < 0.5 || Math.abs(p[1] - q[1]) < 0.5)) out.push({ x0: p[0], y0: p[1], x1: q[0], y1: q[1] });
      });
    sub = [];
  };
  for (let i = 0; i < d.length; ) {
    const op = d[i++];
    const n = ARGS[op];
    if (n === undefined) return;
    if (op === 0) flush(false);
    if (op === 4) flush(true);
    else {
      const [x, y] = [d[i + n - 2], d[i + n - 1]];
      sub.push([m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
    }
    i += n;
  }
  flush(false);
}
