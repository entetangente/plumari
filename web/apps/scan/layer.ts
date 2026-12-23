import type { PDFDocument, PDFFont, PDFPage } from "pdf-lib";
import type { Word } from "@/apps/table/pdf-find";

/** Characters the built-in PDF fonts lack, written with ones they have, so searching still finds them. */
const LIKE: Record<string, string> = { "−": "-", "→": "->", "←": "<-", "≤": "<=", "≥": ">=", "≈": "~", "ﬁ": "fi", "ﬂ": "fl", "′": "'", "″": '"', "□": "", "■": "", "✓": "x" };

/**
 * Puts recognised words invisibly over the picture of a page. They can then be searched, marked and
 * copied in every PDF program. `place` turns places on the upright page into places in the PDF.
 */
export async function addText(doc: PDFDocument, page: PDFPage, font: PDFFont, words: Word[], place: (x: number, y: number) => [number, number]) {
  const { beginText, endText, popGraphicsState, pushGraphicsState, setCharacterSqueeze, setFontAndSize, setTextMatrix, setTextRenderingMode, showText, TextRenderingMode } = await import("pdf-lib");
  const known = new Set(font.getCharacterSet());
  const name = page.node.newFontDictionary(font.name, font.ref);
  page.pushOperators(pushGraphicsState(), beginText(), setTextRenderingMode(TextRenderingMode.Invisible));
  for (const w of words) {
    const t = [...w.s].map((c) => LIKE[c] ?? c).join("").split("").filter((c) => known.has(c.charCodeAt(0))).join("");
    if (!t) continue;
    const base = w.y1 - w.h * 0.2;
    const [x0, y0] = place(w.x0, base), [x1, y1] = place(w.x1, base);
    const long = Math.hypot(x1 - x0, y1 - y0), wide = font.widthOfTextAtSize(t, w.h);
    if (!long || !wide) continue;
    const c = (x1 - x0) / long, s = (y1 - y0) / long;
    page.pushOperators(setFontAndSize(name, w.h), setCharacterSqueeze((long / wide) * 100), setTextMatrix(c, s, -s, c, x0, y0), showText(font.encodeText(t)));
  }
  page.pushOperators(endText(), popGraphicsState());
}
