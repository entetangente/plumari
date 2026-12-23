import type { Word } from "@/apps/table/pdf-find";
import type { Stroke } from "./rules";

type Box = { x0: number; y0: number; x1: number; y1: number };
type TWord = { text: string; confidence: number; bbox: Box };
type TLine = { words: TWord[]; bbox: Box; baseline: Box; rowAttributes?: { ascenders: number; descenders: number; rowHeight: number } };
/** What Tesseract returns, as far as it is used here. */
export type Blocks = { paragraphs: { lines: TLine[] }[] }[];

/** Specks and leftovers of drawn lines that the recognition takes for characters. */
const JUNK = /^[|¦_\-–—~=.,:;'`´"“”„‘’*•·°^\\/<>()[\]{}«»]{1,4}$/;
const KEEP = /^(?:[-–—]|[•·*]|"|„|“)$/;

/** Below this the recognition is often wrong; such words are pointed out. */
const UNSURE = 75;

/** Recognised words with their places in points. `k` is points per pixel. */
export function wordsOf(blocks: Blocks | null, k: number, rules: Stroke[]): { words: Word[]; sure: number; /** how much the rows still lean, as height per width */ slope: number } {
  const words: Word[] = [];
  const slopes: number[] = [];
  let sum = 0, n = 0;
  for (const b of blocks ?? [])
    for (const p of b.paragraphs)
      for (const l of p.lines) {
        const good = l.words.filter((w) => w.text.trim());
        if (!good.length) continue;
        const heights = good.filter((w) => /[\p{Lu}\p{Nd}bdfhklßäöü]/u.test(w.text)).map((w) => w.bbox.y1 - w.bbox.y0).sort((a, b) => a - b);
        const tall = heights.length ? heights[heights.length >> 1] : l.bbox.y1 - l.bbox.y0;
        const { x0, y0, x1, y1 } = l.baseline;
        const slope = x1 > x0 ? (y1 - y0) / (x1 - x0) : 0;
        if (good.length >= 3) slopes.push(slope);
        for (const w of good) {
          const c = w.confidence, t = w.text.trim();
          const high = w.bbox.y1 - w.bbox.y0;
          if ((c < 12 && !/[\p{L}\d].*[\p{L}\d]/u.test(t)) || (JUNK.test(t) && !(KEEP.test(t) && c > 55)) || high > tall * 3.5) continue;
          // An upright line of the table read as a letter.
          if (t.length === 1 && /[|lI1!]/.test(t) && rules.some((r) => r.y1 - r.y0 > r.x1 - r.x0 && r.x0 >= w.bbox.x0 - 3 && r.x1 <= w.bbox.x1 + 3 && r.y0 < w.bbox.y1 && r.y1 > w.bbox.y0)) continue;
          const mid = (w.bbox.x0 + w.bbox.x1) / 2;
          let base = y0 + (mid - x0) * slope;
          if (Math.abs(base - w.bbox.y1) > tall * 0.6) base = w.bbox.y1;
          // Capital letters are about 0.72 of the type size.
          const h = tall / 0.74;
          sum += c * t.length;
          n += t.length;
          words.push({ s: t, x0: w.bbox.x0 * k, x1: w.bbox.x1 * k, y0: (base - h * 0.75) * k, y1: (base + h * 0.2) * k, h: h * k, ...(c < UNSURE ? { low: true } : {}) });
        }
      }
  // Measured heights differ a little from line to line; type of nearly the usual size is the usual size.
  const all = words.map((w) => w.h).sort((a, b) => a - b), usual = all[all.length >> 1];
  for (const w of words) if (Math.abs(w.h / usual - 1) < 0.18) {
    const base = w.y1 - w.h * 0.2;
    Object.assign(w, { h: usual, y0: base - usual * 0.75, y1: base + usual * 0.2 });
  }
  slopes.sort((a, b) => a - b);
  return { words, sure: n ? sum / n : 0, slope: slopes.length >= 3 ? slopes[slopes.length >> 1] : 0 };
}
