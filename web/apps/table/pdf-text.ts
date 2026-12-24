/**
 * Turns running text into rows: one per observation, step or entry, with the time and the measured
 * values it names in columns of their own. Simple rules, no AI: the sentence itself is always kept,
 * so nothing is lost when a rule misses something.
 */
import { joinLines, lineText, toLines, type Line } from "./pdf-find";

export type Section = { title: string; paras: string[] };

const BULLET = /^(?:[-–•·▪○*]|\(?\d{1,3}[.)]|[a-z]\))\s+/;
const NUM = "\\d+(?:[.,]\\d+)?";
const CLOCK = "(?:[01]?\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?(?:\\s*(?:Uhr|h|am|pm))?|(?:[01]?\\d|2[0-3])(?:[.:][0-5]\\d)?\\s*Uhr";
const SPAN = `(?:ca\\.?\\s*|etwa\\s*|about\\s*|~\\s*)?(?:${NUM}(?:\\s*(?:-|–|bis|to)\\s*${NUM})?|ein(?:er|em|e)?|zwei|drei|vier|fünf|zehn|one|two|three|five|ten)\\s*(?:s|sek(?:unden?|\\.)?|sec(?:onds?)?|seconds?|min(?:uten?|utes?|\\.)?|h|std\\.?|stunden?|hours?|tag(?:en|e)?|days?|wochen?|weeks?)(?![\\p{L}\\d/·])`;
const DATE = "\\d{1,2}\\.\\s?\\d{1,2}\\.(?:\\d{4}|\\d{2})?(?!\\d)|\\d{4}-\\d{2}-\\d{2}";
/** A time in front, set off from what follows: "10:32 Uhr: …", "5 min – …", "Nach 5 min …". */
const LEAD = new RegExp(`^(?:t\\s*=\\s*)?((?:(?:${DATE})[,\\s]*)?(?:${CLOCK})|(?:${DATE})|${SPAN})\\s*(?:[:|–-]\\s*|\\t)`, "iu");
const LEAD_CLOCK = new RegExp(`^((?:(?:${DATE})[,\\s]*)?(?:${CLOCK}))\\s+(?=\\S)`, "iu");
/** Does an entry with its own time start here? */
export const timed = (s: string) => LEAD.test(s) || LEAD_CLOCK.test(s);
const WITHIN = new RegExp(`(?<![\\p{L}\\d.,:])(?:(?:nach|after|bei|t\\s*=)\\s*(?:weiteren\\s*|another\\s*)?${SPAN}|(?:um\\s+|at\\s+)?(?:${CLOCK}))`, "iu");
const UNIT = "(?:°\\s?[CF]|K|%|‰|[kmµμn]?g(?:/(?:m?[lL]|mol|cm³|m³))?|[mµμcd]?[lL]|[mµμn]?mol(?:/[lL]|\\s?[·*]\\s?[lL]⁻¹)?|[mµμ]?M|[mµμk]?V|[mµμk]?A|[mkM]?W|k?Wh|[kM]?J|[kMG]?Hz|[hkM]?Pa|m?bar|[nµμmck]?m[²³]?(?:/s²?)?|ppm|rpm|U/min|[kM]?Ω|N|€|EUR)";
const VALUE = new RegExp(`(?:pH(?:-?\\s?(?:Wert|value))?\\s*(?:(?:von|of|=|:|ist|is|beträgt|liegt bei|ca\\.)\\s*)*${NUM})|(?<![\\p{L}\\d.,])[-+−±]?\\s?${NUM}(?:\\s*(?:-|–|bis|to|±)\\s*${NUM})?\\s?${UNIT}(?![\\p{L}\\d])`, "gu");

const ABBR = /(?:^|[\s(])(?:z|b|d|h|u|a|o|s|i|e|v|ca|bzw|ggf|evtl|min|max|sek|std|nr|abb|tab|fig|vgl|usw|etc|inkl|dr|prof|temp|vol|konz|approx|vs|no|\d{1,2})\.$/i;
/** Sentences; "z. B.", "ca. 5" and "12. Mai" do not end one. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  let from = 0;
  for (const m of text.matchAll(/[.!?]["“”)]?\s+(?=[\p{Lu}\d„"(])/gu)) {
    const end = m.index + m[0].length;
    if (m[0][0] === "." && ABBR.test(text.slice(from, m.index + 1))) continue;
    out.push(text.slice(from, end).trim());
    from = end;
  }
  out.push(text.slice(from).trim());
  return out.filter(Boolean);
}

/** Pages set in two columns are read down the left one first. Lines across both, such as a title, stay in front. */
export function readingOrder(lines: Line[], width: number): Line[] {
  if (lines.length < 12) return lines;
  let at = 0, least = Infinity;
  for (let x = width * 0.35; x <= width * 0.65; x += 2) {
    const n = lines.filter((l) => l.words.some((w) => w.x0 < x + 4 && w.x1 > x - 4)).length;
    if (n < least) [least, at] = [n, x];
  }
  const cross = lines.filter((l) => l.words.some((w) => w.x0 < at + 4 && w.x1 > at - 4));
  const rest = lines.filter((l) => !cross.includes(l)).flatMap((l) => l.words);
  const [left, right] = [toLines(rest.filter((w) => w.x1 <= at)), toLines(rest.filter((w) => w.x0 >= at))];
  const wide = (ls: Line[]) => ls.length >= 8 && ls.filter((l) => l.x1 - l.x0 > width * 0.22).length > ls.length * 0.6;
  return least <= lines.length * 0.25 && wide(left) && wide(right) ? [...cross, ...left, ...right] : lines;
}

/** Lines of all pages as sections with paragraphs. A heading is larger, bold or numbered, short and without a full stop. */
export function sections(pages: Line[][]): Section[] {
  const all = pages.flat();
  if (!all.length) return [];
  const sizes = new Map<number, number>();
  for (const l of all) sizes.set(Math.round(l.h * 2) / 2, (sizes.get(Math.round(l.h * 2) / 2) ?? 0) + lineText(l.words).length);
  const body = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
  const out: Section[] = [{ title: "", paras: [] }];
  let para: string[] = [];
  const flush = () => {
    const t = joinLines(para);
    if (t) out[out.length - 1].paras.push(t);
    para = [];
  };
  for (const lines of pages) {
    const right = Math.max(...lines.map((l) => l.x1));
    lines.forEach((l, i) => {
      const t = lineText(l.words);
      const prev = lines[i - 1];
      const gap = prev ? l.y0 - prev.y0 : 0;
      const heading = t.length <= 90 && !/[.!?;,]$/.test(t) && !LEAD.test(t) && (l.h > body * 1.12 || (!/^[^:]+:\s+\S/.test(t) && ((/\p{L}{2}/u.test(t) && l.words.every((w) => w.bold)) || (/^\d+(?:\.\d+)*\.?\s+\p{Lu}/u.test(t) && t.split(" ").length <= 5 && gap > l.h * 1.7) || /^\p{Lu}[\p{L} ]{2,30}:$/u.test(t))));
      if (heading) {
        flush();
        out.push({ title: t.replace(/:$/, "").replace(/^\d+(?:\.\d+)*[.)]?\s+/, ""), paras: [] });
        return;
      }
      // A new paragraph: more space, a bullet, a time in front, or the line before ended early.
      const starts = prev && (gap > l.h * 1.65 || BULLET.test(t) || LEAD.test(t) || LEAD_CLOCK.test(t) || (/[.!?:]$/.test(lineText(prev.words)) && prev.x1 < right - (right - lines[0].x0) * 0.15) || /^[^:.]{2,40}:\s+\S/.test(t));
      if (starts) flush();
      para.push(t);
    });
    // A sentence may go on across the page break.
    if (/[.!?:]$/.test(para[para.length - 1] ?? "")) flush();
  }
  flush();
  return out.filter((s) => s.paras.length);
}

export type Names = { time: string; seen: string; value: string; nr: string; text: string; label: string; entry: string };
/** Rows for a section, with a header. Columns nobody would need stay away. */
export function textRows(paras: string[], n: Names): string[][] {
  const pair = /^([^:]{2,40}):\s+(\S.*)$/;
  const pairs = paras.map((p) => (LEAD.test(p) ? null : pair.exec(p)));
  if (paras.length >= 2 && pairs.filter(Boolean).length >= paras.length * 0.7)
    return [[n.label, n.entry], ...paras.map((p, i) => (pairs[i] ? [pairs[i]![1], pairs[i]![2]] : ["", p]))];
  const rows: [string, string, string][] = [];
  for (const raw of paras) {
    const p = raw.replace(BULLET, "");
    const lead = LEAD.exec(p) ?? LEAD_CLOCK.exec(p);
    const text = lead ? p.slice(lead[0].length) : p;
    // An entry with its own time stays in one piece.
    const parts = lead ? [text] : sentences(text);
    for (const s of parts) {
      const time = lead?.[1] ?? WITHIN.exec(s)?.[0].replace(/^(?:um|at|t\s*=)\s*/i, "") ?? "";
      const values = [...s.matchAll(VALUE)].map((m) => m[0].trim().replace(/^pH.*?(?=\d)/, "pH "));
      rows.push([time.trim(), s, [...new Set(values)].join("; ")]);
    }
  }
  const time = rows.some((r) => r[0]), value = rows.some((r) => r[2]);
  if (!time && !value) return [[n.nr, n.text], ...rows.map((r, i) => [String(i + 1), r[1]])];
  return [[n.time, n.seen, n.value], ...rows].map((r) => r.filter((_, i) => i === 1 || (i === 0 ? time : value)));
}
