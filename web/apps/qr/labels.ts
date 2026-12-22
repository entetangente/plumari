import { qrSvg, svgToPng, type Look } from "./render";

/** One line of a series: what the code holds and, after a tab, the text printed below it. */
export function entry(line: string) {
  const [data, ...rest] = line.split("\t");
  return { data: data.trim(), label: rest.join(" ").replace(/\s+/g, " ").trim() };
}

const LINK = /^(https?:\/\/|www\.)\S+$/i;
const CODE = /^(code|id|nr\.?|no\.?|nummer|number|link|url|adresse|web(site|seite)?|sku|ean|inventar.*|serien.*|serial.*|artikel(nummer|nr\.?)|.*(-|_)?id|.*(nummer|number))$/i;
const LABEL = /^(name|bezeichnung|titel|title|label|beschriftung|beschreibung|description|artikel|item|gerät|device|gast|guest)$/i;

/**
 * Lines for a series from a table. The code comes from the column with links, else from one that is
 * named like a code, else from the first. The label comes from a column named like one, else the next filled one.
 */
export function linesFromTable(rows: string[][]) {
  const all = rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
  if (!all.length) return [];
  const cols = Math.max(...all.map((r) => r.length));
  const idx = Array.from({ length: cols }, (_, i) => i);
  const [head, ...body] = all;
  const col = (i: number) => body.map((r) => r[i] ?? "").filter(Boolean);
  const mostly = (i: number, re: RegExp) => col(i).length > 0 && col(i).filter((c) => re.test(c)).length / col(i).length > 0.6;
  // A heading differs in kind from what stands below it, or simply has a usual name.
  const isHead = body.length > 0 && !head.some((c) => LINK.test(c)) && (head.some((c) => CODE.test(c) || LABEL.test(c)) || idx.some((i) => head[i] && ((mostly(i, /\d/) && !/\d/.test(head[i])) || mostly(i, LINK))));
  const named = (re: RegExp, not = -1) => (isHead ? idx.findIndex((i) => i !== not && re.test(head[i] ?? "")) : -1);
  const first = (...c: number[]) => c.find((i) => i >= 0) ?? -1;
  const data = first(idx.findIndex((i) => mostly(i, LINK)), named(CODE), 0);
  const label = first(named(LABEL, data), idx.findIndex((i) => i !== data && all.some((r) => r[i])));
  return (isHead ? body : all).filter((r) => r[data]).map((r) => (label >= 0 && r[label] ? `${r[data]}\t${r[label]}` : r[data]).replace(/[\r\n]+/g, " "));
}

/** Label sheets on A4: codes per page, in columns and rows. */
export const SHEETS = { 12: [3, 4], 24: [4, 6], 40: [5, 8] } as const;
export type PerPage = keyof typeof SHEETS;
const A4 = [595.28, 841.89];
const EDGE = 28;

/** A code with its text below, drawn as one picture so every script and emoji prints. */
async function label(line: string, look: Look, w: number, h: number) {
  const { data, label: text } = entry(line);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  const font = Math.round(h * 0.068);
  const side = Math.min(w, h - font * 3);
  const img = await createImageBitmap(await svgToPng(qrSvg(data, look), Math.round(side)));
  ctx.drawImage(img, (w - side) / 2, 0, side, side);
  img.close();
  ctx.fillStyle = "#000";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.font = `600 ${font}px system-ui, sans-serif`;
  wrap(text || data.replace(/^https?:\/\/(www\.)?/, ""), (t) => ctx.measureText(t).width <= w * 0.94, 2).forEach((t, i) => ctx.fillText(t, w / 2, side + font * 0.3 + i * font * 1.25));
  return new Uint8Array(await (await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("png"))), "image/png"))).arrayBuffer());
}

/** Break a text into at most `max` lines; what does not fit ends with an ellipsis. */
export function wrap(text: string, fits: (t: string) => boolean, max: number) {
  const out: string[] = [];
  let rest = [...text];
  while (rest.length && out.length < max) {
    if (fits(rest.join(""))) return [...out, rest.join("")];
    let n = 1;
    const last = out.length === max - 1;
    while (n < rest.length && fits(rest.slice(0, n + 1).join("") + (last ? "…" : ""))) n++;
    if (last) return [...out, rest.slice(0, n).join("").trimEnd() + "…"];
    const space = rest[n] === " " ? n : rest.slice(0, n).lastIndexOf(" ");
    const cut = space > n / 3 ? space : n;
    out.push(rest.slice(0, cut).join("").trim());
    rest = [...rest.slice(cut).join("").trimStart()];
  }
  return out;
}

export async function sheetPdf(lines: string[], look: Look, per: PerPage) {
  const { PDFDocument, rgb } = await import("pdf-lib");
  const [cols, rows] = SHEETS[per];
  const cw = (A4[0] - EDGE * 2) / cols, ch = (A4[1] - EDGE * 2) / rows;
  const pad = Math.min(cw, ch) * 0.07;
  const doc = await PDFDocument.create();
  doc.setProducer("plumari");
  doc.setCreator("plumari");
  let page = doc.addPage([A4[0], A4[1]]);
  for (const [i, l] of lines.entries()) {
    const at = i % per;
    if (i && !at) page = doc.addPage([A4[0], A4[1]]);
    const x = EDGE + (at % cols) * cw, y = A4[1] - EDGE - (Math.floor(at / cols) + 1) * ch;
    page.drawRectangle({ x, y, width: cw, height: ch, borderColor: rgb(0.8, 0.8, 0.8), borderWidth: 0.5, borderDashArray: [3, 3] });
    // 300 dots per inch
    const w = cw - pad * 2, h = ch - pad * 2;
    page.drawImage(await doc.embedPng(await label(l, look, Math.round((w / 72) * 300), Math.round((h / 72) * 300))), { x: x + pad, y: y + pad, width: w, height: h });
  }
  return new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" });
}
