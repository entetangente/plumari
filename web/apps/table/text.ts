/** Turns pasted text into tables: every way of splitting it that makes sense, the most likely one first. */
import { parseAny, parseCsv, square, type Grid } from "./lib";
import { pageTables, type Word } from "./pdf-find";
import { textRows, timed, type Names } from "./pdf-text";
import { bare, blockRows, labelRows, lineRows, linesOf, type Kind } from "./rows";

export type Way = "cells" | "entries" | "pairs" | "blocks" | "values" | "steps" | "list";
export const WAYS: Way[] = ["cells", "entries", "pairs", "blocks", "values", "steps", "list"];
/** `left`: lines that belong to no row and are not in the table. */
export type Split = { way: Way; grid: Grid; header: boolean; left: number };
export type TextNames = Names & { kinds: Record<Kind, string>; column: (n: number) => string };
export const MAX_TEXT = 500_000;

const commaInNumber = (l: string) => /\d,\d/.test(l);
/** Text with real separators: from Excel, Word, a web page or a CSV file. Lines around the table are left out. */
function cells(text: string): { grid: Grid; left: number } | null {
  const lines = linesOf(text), some = lines.filter((l) => l.trim());
  if (/^\s*[[{|]/.test(text)) {
    const { grid } = parseAny(text);
    if (grid.length > 1 && grid[0].length > 1) return { grid, left: 0 };
  }
  const tabs = some.filter((l) => l.includes("\t")).length;
  for (const d of ["\t", ";", "|", ","]) {
    if (d === "," && some.filter((l) => commaInNumber(l) && !l.includes('"')).length >= some.length * 0.3 && !some.every((l) => /^[\d.,\s-]+$/.test(l) && l.split(",").length > 2)) continue;
    // Cells in quotes may hold line breaks, so such a text is read as a whole.
    if (text.includes('"') && some[0].includes(d)) {
      const g = parseCsv(text.trim(), d).filter((r) => r.some((c) => c.trim()));
      if (g.length > 1 && g[0].length > 1 && g.every((r) => r.length === g[0].length)) return { grid: g, left: 0 };
    }
    if (d === "\t" && tabs >= 2 && tabs >= some.length * 0.5) {
      const inside = some.filter((l) => l.includes(d));
      return { grid: square(inside.map((l) => l.split(d).map((c) => c.trim()))), left: some.length - inside.length };
    }
    const n = some.map((l) => l.split(d).length);
    // Tabs never appear by chance, so a few rows of them inside a longer text are enough.
    const enough = d === "\t" ? 0 : some.length * 0.6;
    let best = [0, 0];
    for (let i = 0; i < n.length; ) {
      let j = i + 1;
      while (j < n.length && n[j] === n[i]) j++;
      if (n[i] > 1 && j - i > best[1] - best[0]) best = [i, j];
      i = j;
    }
    const rows = best[1] - best[0];
    // Sentences have commas too; a table has short cells.
    const split = some.slice(...best).map((l) => l.split(d).map((c) => c.trim()));
    const short = split.flat().filter((c) => c.length <= 40).length >= split.flat().length * 0.9;
    if (rows >= 2 && rows >= enough && (d !== "," || (short && !split.every((r) => /[.!?]$/.test(r[r.length - 1]))))) return { grid: split, left: some.length - rows };
  }
  return spaced(some);
}

/** Columns made with spaces, as in a terminal or an e-mail: the place of each letter tells its column. */
function spaced(lines: string[]): { grid: Grid; left: number } | null {
  const wide = lines.filter((l) => /\S {2,}\S/.test(l.trim()));
  if (wide.length < 2 || wide.length < lines.length * 0.5 || lines.length > 2000) return null;
  const parts = wide.map((l) => l.trim().split(/ {2,}/));
  if (parts.every((p) => p.length === parts[0].length)) return { grid: parts, left: lines.length - wide.length };
  const words = lines.flatMap((l, y) => [...l.matchAll(/\S+/g)].map((m): Word => ({ s: m[0], x0: m.index * 6, x1: (m.index + m[0].length) * 6 - 0.5, y0: y * 12, y1: y * 12 + 10, h: 10 })));
  const t = pageTables({ n: 1, w: 6000, h: lines.length * 12, words, rules: [] }).sort((a, b) => b.grid.length - a.grid.length)[0];
  if (!t || t.grid.length < 2) return null;
  const inside = lines.filter((_, y) => y * 12 >= t.box.y0 - 1 && y * 12 <= t.box.y1).length;
  return inside < lines.length * 0.5 ? null : { grid: t.grid, left: lines.length - inside };
}

/** Lines that were only broken because the page was full become paragraphs again. */
function paragraphs(text: string): string[] {
  return linesOf(text).join("\n").split(/\n\s*\n/).flatMap((block) => {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const right = Math.max(0, ...lines.map((l) => l.length));
    const out: string[] = [];
    lines.forEach((l, i) => {
      const before = lines[i - 1];
      const goesOn = before && right > 45 && before.length > right * 0.7 && !/[.!?:]$/.test(before) && !timed(l) && !/^(?:[-–•*]|\d{1,3}[.)])\s/.test(l);
      if (goesOn) out[out.length - 1] = /\p{Ll}-$/u.test(before) && /^\p{Ll}/u.test(l) ? out[out.length - 1].slice(0, -1) + l : `${out[out.length - 1]} ${l}`;
      else out.push(l);
    });
    return out;
  });
}

/** "tree – Baum", "Anna → Kasse": the same separator with spaces around it in nearly every line. */
function dashed(lines: string[]): { grid: Grid; left: number } | null {
  if (lines.length < 2) return null;
  for (const d of [/\s+[–—-]\s+/, /\s+(?:->|=>|→)\s+/, /\s+=\s+/, /\s+\/\s+/]) {
    const g = bare(lines).map((l) => l.split(d).map((c) => c.trim()));
    const n = g[0].length;
    if (n > 1 && n <= 8 && g.every((r) => r.length === n && r.every((c) => c && c.length <= 80)) && !lines.some((l) => /\d\s+[-–]\s+\d/.test(l))) return { grid: g, left: 0 };
  }
  return null;
}

/** Does the first row name the columns? Words only, and something else below. */
function named(g: Grid): boolean {
  const number = (c: string) => /\d/.test(c);
  if (g.length < 2 || g[0].some((c) => !c || number(c)) || new Set(g[0]).size < g[0].length) return false;
  return g[0].some((_, i) => g.slice(1).filter((r) => number(r[i] ?? "")).length >= (g.length - 1) * 0.5) || g[0].every((c) => c.length <= 24 && !/[.!?]$/.test(c));
}

export function splitText(raw: string, n: TextNames): Split[] {
  const text = raw.slice(0, MAX_TEXT);
  const lines = linesOf(text).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const out: Split[] = [];
  const add = (way: Way, grid: Grid, header: boolean, left = 0) => void (grid.length > (header ? 1 : 0) && out.push({ way, grid: square(grid), header, left }));
  const titles = (kinds: Kind[], rows: string[][]) => {
    const names = kinds.map((k, i) => {
      if (k !== "amount") return n.kinds[k];
      const units = (r: RegExp) => rows.every((x) => !x[i] || r.test(x[i]));
      return units(/\d\s?(?:s|Sek\S*|min|Minuten?|h|Std\.?)$/i) ? n.time : units(/\d\s?(?:°[CF]|kWh|[WVA])$/) ? n.value : n.kinds.amount;
    });
    return names.map((x, i) => {
      const same = names.slice(0, i).filter((y) => y === x).length;
      return x + (same ? ` ${same + 1}` : "");
    });
  };

  const c = cells(text);
  if (c) add("cells", c.grid, named(c.grid), c.left);
  const l = labelRows(text);
  if (l?.many) add("entries", [l.labels!, ...l.rows], true, l.left);
  else if (l) add("pairs", [[n.label, n.entry], ...l.rows], true, l.left);
  const b = blockRows(text);
  if (b && !l) add("blocks", [b.rows[0].map((_, i) => n.column(i + 1)), ...b.rows], true);
  const d = c || l || b ? null : dashed(lines);
  if (d) add("cells", [d.grid[0].map((_, i) => n.column(i + 1)), ...d.grid], true);
  const v = lineRows(text);
  const values = () => v && add("values", [v.labels ?? titles(v.kinds!, v.rows), ...v.rows], true);

  const paras = paragraphs(text);
  const steps = textRows(paras, n);
  const useful = steps[0].includes(n.time) || steps[0].includes(n.value);
  const prose = paras.filter((p) => /[.!?]["“”)]?$/.test(p) || p.length > 90).length >= paras.length * 0.5;
  const notes = useful && !v?.kinds?.includes("money") && (prose || (steps[0].includes(n.time) && steps[0].includes(n.value) && paras.filter(timed).length >= paras.length * 0.5));
  if (notes) add("steps", steps, true);
  values();
  if (!notes && prose && steps[0].length > 1 && !steps[0].includes(n.label)) add("steps", steps, true);
  // A single line such as "Anna, Ben, Clara" is a list as well.
  const parts = lines.length === 1 ? lines[0].split(/\s*[,;]\s*/).filter(Boolean) : [];
  const list = parts.length >= 3 && parts.every((p) => p.length <= 40) ? parts : bare(lines);
  add("list", [[n.kinds.text], ...list.map((x) => [x])], true);
  return out;
}
