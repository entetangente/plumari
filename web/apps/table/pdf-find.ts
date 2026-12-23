/**
 * Finds tables on a PDF page from what the page really contains: pieces of text with their place,
 * and drawn lines. No DOM and no pdf.js in here, so it can be tested on plain data.
 *
 * Two ways lead to a table: lines that form a grid (tables from Word, Excel or a form), or text that
 * stands in columns without lines (statements, price lists, measurements).
 * All places are in points from the top left corner of the page.
 */
export type Word = { s: string; x0: number; x1: number; y0: number; y1: number; /** size of the type */ h: number; bold?: boolean; /** read from a picture, and not sure */ low?: boolean };
/** A straight horizontal or vertical line. */
export type Rule = { x0: number; y0: number; x1: number; y1: number };
export type PageData = { n: number; w: number; h: number; words: Word[]; rules: Rule[] };
export type Line = { words: Word[]; x0: number; x1: number; y0: number; y1: number; h: number };
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type Table = { page: number; box: Box; grid: string[][]; ruled: boolean; /** the grid with its empty columns */ raw: string[][]; /** column borders, to recognise the same table on the next page */ xs: number[] };

const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);

/* ---------- text ---------- */

/** Words that share a height become a line. Raised and lowered signs (cm³, H₂O) stay on their line. */
export function toLines(words: Word[]): Line[] {
  const out: Line[] = [];
  // Big words first, so a small raised digit joins its line instead of starting one.
  for (const w of [...words].sort((a, b) => b.h - a.h || a.y0 - b.y0)) {
    let best: Line | null = null;
    let most = 0.5;
    for (const l of out) {
      const o = (Math.min(l.y1, w.y1) - Math.max(l.y0, w.y0)) / Math.min(w.y1 - w.y0, l.y1 - l.y0);
      if (o > most) {
        most = o;
        best = l;
      }
    }
    if (best) {
      best.words.push(w);
      best.x0 = Math.min(best.x0, w.x0);
      best.x1 = Math.max(best.x1, w.x1);
    } else out.push({ words: [w], x0: w.x0, x1: w.x1, y0: w.y0, y1: w.y1, h: w.h });
  }
  for (const l of out) l.words.sort((a, b) => a.x0 - b.x0);
  return out.sort((a, b) => a.y0 - b.y0);
}

const RAISED: Record<string, string> = Object.fromEntries([..."0123456789+-−–=()n"].map((c, i) => [c, [..."⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁻⁻⁼⁽⁾ⁿ"][i]]));
const LOWERED: Record<string, string> = Object.fromEntries([..."0123456789+-−–=()"].map((c, i) => [c, [..."₀₁₂₃₄₅₆₇₈₉₊₋₋₋₌₍₎"][i]]));

/** The words of one line as text. "10" with a raised "-3" must not become "10-3". */
export function lineText(words: Word[]): string {
  const big = Math.max(0, ...words.map((w) => w.h));
  const base = words.find((w) => w.h > big * 0.9);
  let s = "";
  let prev: Word | null = null;
  for (const w of words) {
    let t = w.s;
    if (base && w.h < big * 0.82 && prev && w.x0 - prev.x1 < big * 0.3) {
      const mid = (w.y0 + w.y1) / 2 - (base.y0 + base.y1) / 2;
      const map = mid < -big * 0.1 ? RAISED : mid > big * 0.1 ? LOWERED : null;
      const swap = (part: string) => [...part].map((c) => map![c]).join("");
      // A bracket alone stays as it is: "(aq)" has no small letters to go with it. In "3(aq)" only the 3 changes.
      if (map && /[^()]/.test(t) && [...t].every((c) => map[c])) t = swap(t);
      else if (map) t = t.replace(/^\d+(?=\()/, swap);
      // There is no raised comma, and "10" with a raised "0,5" must not become "100,5".
      if (map === RAISED && /^[-+−–]?\d+[.,]\d+$/.test(t)) t = `^${t}`;
    }
    if (prev && w.x0 - prev.x1 > Math.min(prev.h, w.h) * 0.12) s += " ";
    s += t;
    prev = w;
  }
  return s.replace(/\s+/g, " ").trim();
}

/** Lines of one cell or paragraph as running text; words divided at the end of a line are put together again. */
export function joinLines(lines: string[]): string {
  return lines.filter(Boolean).reduce((a, b) => {
    if (!a) return b;
    if (/\p{Ll}[-\u00ad]$/u.test(a) && /^\p{Ll}/u.test(b) && !/^(und|oder|bzw|and|or)\b/.test(b)) return a.slice(0, -1) + b;
    return /[\p{L}₀-₉]-$/u.test(a) && /^\p{Lu}/u.test(b) ? a + b : `${a} ${b}`;
  }, "");
}
const cellText = (words: Word[]) => joinLines(toLines(words).map((l) => lineText(l.words)));

/** Words with a wide gap between them belong to different columns. */
function chunks(l: Line, k = 1.1) {
  const out: Word[][] = [];
  for (const w of l.words) {
    const c = out[out.length - 1];
    if (c && w.x0 - Math.max(...c.map((x) => x.x1)) < l.h * k) c.push(w);
    else out.push([w]);
  }
  return out;
}

/* ---------- fractions ---------- */

/** Letters of formula fonts (𝑚𝑜𝑙) are signs of their own; written plainly they can be searched and typed. */
export const plainLetters = (s: string) => s.replace(/[\u{1d400}-\u{1d7ff}]/gu, (c) => c.normalize("NFKC"));
const isFormula = (s: string) => /[\u{1d400}-\u{1d7ff}]/u.test(s);

/**
 * A fraction is two pieces of text with a short line between them. It becomes one word, "mol/L",
 * and its line goes away, so that it is not taken for the border of a table.
 */
export function withFractions(p: PageData): PageData {
  let words = p.words;
  const gone = new Set<Rule>();
  const flat = p.rules.filter((r) => Math.abs(r.y1 - r.y0) <= 1 && Math.abs(r.x1 - r.x0) < 160 && Math.abs(r.x1 - r.x0) > 3);
  if (flat.length > 2000) return p;
  const up = p.rules.filter((r) => Math.abs(r.x1 - r.x0) <= 1 && Math.abs(r.y1 - r.y0) > 3);
  // Short lines first: a fraction can stand inside another one.
  for (const r of flat.sort((a, b) => Math.abs(a.x1 - a.x0) - Math.abs(b.x1 - b.x0))) {
    const [x0, x1, y] = [Math.min(r.x0, r.x1), Math.max(r.x0, r.x1), (r.y0 + r.y1) / 2];
    if (up.some((v) => v.x0 > x0 - 2 && v.x0 < x1 + 2 && Math.min(v.y0, v.y1) < y + 2 && Math.max(v.y0, v.y1) > y - 2)) continue;
    const off = (w: Word) => Math.abs(mid(w.y0, w.y1) - y);
    // A small raised sign reaches as far as the letters it belongs to.
    const size = Math.max(0, ...words.filter((w) => off(w) < w.h * 1.2 && w.x1 > x0 - w.h * 1.2 && w.x0 < x1 + w.h * 1.2).map((w) => w.h));
    const near = words.filter((w) => off(w) < size * 1.2);
    const over = near.filter((w) => mid(w.x0, w.x1) > x0 && mid(w.x0, w.x1) < x1);
    const top = over.filter((w) => mid(w.y0, w.y1) < y - size * 0.2), low = over.filter((w) => mid(w.y0, w.y1) > y + size * 0.2);
    if (!top.length || !low.length || top.length + low.length !== over.length) continue;
    if (toLines(top).length > 1 || toLines(low).length > 1) continue;
    const span = (ws: Word[]) => [Math.min(...ws.map((w) => w.x0)), Math.max(...ws.map((w) => w.x1))];
    const parts = [span(top), span(low)];
    // Both parts are centred on the line, and the line is about as long as the longer one.
    if (parts.some(([a, b]) => Math.abs(mid(a, b) - mid(x0, x1)) > 2 + (x1 - x0) * 0.08)) continue;
    if (x1 - x0 > Math.max(...parts.map(([a, b]) => b - a)) * 1.3 + 3) continue;
    // Underlined words have the rest of their sentence beside them, a fraction has it beside its line.
    const beside = near.filter((w) => !over.includes(w) && Math.abs(mid(w.y0, w.y1) - y) < w.h * 0.25 && (w.x1 <= x0 + 2 ? x0 - w.x1 : w.x0 - x1) < w.h * 1.2);
    if (!beside.length && !over.every((w) => isFormula(w.s) || w.h < 7)) continue;
    const text = [top, low].map((ws) => lineText([...ws].sort((a, b) => a.x0 - b.x0))).map((s) => (/[\s+·∙*/−-]/.test(s) ? `(${s})` : s));
    const h = Math.max(...(beside.length ? beside : over).map((w) => w.h));
    words = [...words.filter((w) => !over.includes(w)), { s: text.join("/"), x0, x1, y0: y - h * 0.475, y1: y + h * 0.475, h }];
    gone.add(r);
  }
  return { ...p, words: words.map((w) => (isFormula(w.s) ? { ...w, s: plainLetters(w.s) } : w)), rules: gone.size ? p.rules.filter((r) => !gone.has(r)) : p.rules };
}

/* ---------- tables with lines ---------- */

const TOL = 3;
type Seg = { at: number; a: number; b: number };

/** Pieces of the same line become one line. */
function merge(segs: Seg[]): Seg[] {
  const out: Seg[] = [];
  for (const s of segs.sort((p, q) => p.at - q.at || p.a - q.a)) {
    const m = out.findLast((o) => Math.abs(o.at - s.at) <= 1.5 && s.a <= o.b + TOL && s.b >= o.a - TOL);
    if (m) {
      m.a = Math.min(m.a, s.a);
      m.b = Math.max(m.b, s.b);
    } else out.push({ ...s });
  }
  return out;
}
/** Nearly equal places become one place. */
function snap(v: number[]): number[] {
  const out: number[][] = [];
  for (const x of [...v].sort((a, b) => a - b)) {
    const g = out[out.length - 1];
    if (g && x - g[g.length - 1] <= TOL) g.push(x);
    else out.push([x]);
  }
  return out.map((g) => g.reduce((a, b) => a + b, 0) / g.length);
}

export function ruledTables(p: PageData): Table[] {
  const hs = merge(p.rules.filter((r) => Math.abs(r.y1 - r.y0) <= 1).map((r) => ({ at: (r.y0 + r.y1) / 2, a: Math.min(r.x0, r.x1), b: Math.max(r.x0, r.x1) }))).filter((s) => s.b - s.a > 8);
  const vs = merge(p.rules.filter((r) => Math.abs(r.x1 - r.x0) <= 1).map((r) => ({ at: (r.x0 + r.x1) / 2, a: Math.min(r.y0, r.y1), b: Math.max(r.y0, r.y1) }))).filter((s) => s.b - s.a > 5);
  if (hs.length > 3000 || vs.length > 3000) return []; // a drawing, not a table
  // Lines that touch each other belong to the same grid.
  const group = [...hs, ...vs].map((_, i) => i);
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  hs.forEach((h, i) =>
    vs.forEach((v, j) => {
      if (v.at >= h.a - TOL && v.at <= h.b + TOL && h.at >= v.a - TOL && h.at <= v.b + TOL) group[root(i)] = root(hs.length + j);
    }),
  );
  const sets = new Map<number, { h: Seg[]; v: Seg[] }>();
  [...hs, ...vs].forEach((s, i) => {
    const r = root(i);
    if (!sets.has(r)) sets.set(r, { h: [], v: [] });
    sets.get(r)![i < hs.length ? "h" : "v"].push(s);
  });
  const out: Table[] = [];
  for (const { h, v } of sets.values()) {
    if (!h.length || !v.length) continue;
    const xs = snap(v.map((s) => s.at));
    const ys = snap(h.map((s) => s.at));
    // Some tables have no outer frame; there the ends of the lines are the border.
    const [left, right] = [Math.min(...h.map((s) => s.a)), Math.max(...h.map((s) => s.b))];
    const [top, bottom] = [Math.min(...v.map((s) => s.a)), Math.max(...v.map((s) => s.b))];
    if (left < xs[0] - 8) xs.unshift(left);
    if (right > xs[xs.length - 1] + 8) xs.push(right);
    if (top < ys[0] - 6) ys.unshift(top);
    if (bottom > ys[ys.length - 1] + 6) ys.push(bottom);
    if (xs.length < 3 || ys.length < 2 || xs.length > 60) continue;
    const inside = p.words.filter((w) => mid(w.x0, w.x1) > xs[0] && mid(w.x0, w.x1) < xs[xs.length - 1] && mid(w.y0, w.y1) > ys[0] && mid(w.y0, w.y1) < ys[ys.length - 1]);
    finer(toLines(inside), xs);
    const cols = xs.length - 1, rows = ys.length - 1;
    // Cells without a line between them are one merged cell; its text goes to its first field.
    const owner = Array.from({ length: rows * cols }, (_, i) => i);
    const find = (i: number): number => (owner[i] === i ? i : (owner[i] = find(owner[i])));
    const join = (a: number, b: number) => ([a, b] = [find(a), find(b)].sort((x, y) => x - y), (owner[b] = a));
    const on = (segs: Seg[], at: number, a: number, b: number) => segs.some((s) => Math.abs(s.at - at) <= TOL && s.a <= a + (b - a) * 0.3 && s.b >= b - (b - a) * 0.3);
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        if (x + 1 < cols && !on(v, xs[x + 1], ys[y], ys[y + 1])) join(y * cols + x, y * cols + x + 1);
        if (y + 1 < rows && !on(h, ys[y + 1], xs[x], xs[x + 1])) join(y * cols + x, (y + 1) * cols + x);
      }
    const cells = new Map<number, Word[]>();
    for (const w of inside) {
      const [cx, cy] = [mid(w.x0, w.x1), mid(w.y0, w.y1)];
      const i = find((ys.findLastIndex((y) => y <= cy)) * cols + xs.findLastIndex((x) => x <= cx));
      cells.set(i, [...(cells.get(i) ?? []), w]);
    }
    // Often only the head has lines between the columns. Text below that keeps to the same columns is split there.
    for (const [i, ws] of [...cells]) {
      const parts = toLines(ws).flatMap((l) => chunks(l, 0.6));
      const at = parts.map((c) => colOf(c[0], xs));
      if (new Set(at).size < 2 || parts.some((c) => crosses(c, xs))) continue;
      const y = Math.floor(i / cols);
      cells.delete(i);
      parts.forEach((c, k) => {
        const to = y * cols + at[k];
        cells.set(to, [...(cells.get(to) ?? []), ...c]);
      });
    }
    let grid: string[][] = [];
    for (let y = 0; y < rows; y++) {
      const row = Array.from({ length: cols }, (_, x) => cells.get(y * cols + x) ?? []);
      grid.push(...splitRow(row, xs));
    }
    const raw = grid.filter((r) => r.some(Boolean));
    grid = tidy(grid);
    const full = grid.flat().filter(Boolean).length;
    if (grid.length < 2 || (grid[0]?.length ?? 0) < 2 || full < 4 || full / (grid.length * grid[0].length) < 0.15) continue;
    out.push({ page: p.n, box: { x0: xs[0], x1: xs[cols], y0: ys[0], y1: ys[rows] }, grid, raw, ruled: true, xs });
  }
  // A frame around a whole table is no table of its own.
  return out.filter((t) => !out.some((o) => o !== t && contains(o.box, t.box))).sort((a, b) => a.box.y0 - b.box.y0 || a.box.x0 - b.box.x0);
}
const mid = (a: number, b: number) => (a + b) / 2;
const contains = (o: Box, i: Box) => o.x0 <= i.x0 + 1 && o.x1 >= i.x1 - 1 && o.y0 <= i.y0 + 1 && o.y1 >= i.y1 - 1;

/**
 * Some tables have lines between the columns only. Then one field holds many rows, which shows
 * in every column having text at the same heights.
 */
function splitRow(row: Word[][], xs: number[]): string[][] {
  const all = toLines(row.flat());
  const used = row.filter((c) => c.length).length;
  if (all.length < 3 || used < 2) return [row.map(cellText)];
  const need = Math.max(2, Math.ceil(used * 0.6));
  const at = all.map((l) => row.map((c) => l.words.filter((w) => c.includes(w))));
  const full = at.filter((r) => r.filter((c) => c.length).length >= need).length;
  const numbers = at[0].map((_, i) => at.map((r) => r[i]).flatMap((c, y) => (c.length ? [[y, lineText(c)] as const] : []))).filter((c) => c.length > 1 && c.every((x) => numeric(x[1])));
  // Two columns with nothing but numbers, line by line at the same heights, are rows as well.
  const pairs = numbers.length > 1 && numbers.every((c) => String(c.map((x) => x[0])) === String(numbers[0].map((x) => x[0])));
  if (!pairs && (full / all.length < 0.7 || !numbers.length)) return [row.map(cellText)];
  return rowsOf(all, xs);
}

/** Two columns of numbers can stand so close, or under one common heading, that they passed for one. */
function finer(lines: Line[], xs: number[]) {
  for (let i = xs.length - 2; i >= 0; i--) {
    const parts = lines.map((l) => l.words.filter((w) => mid(w.x0, w.x1) > xs[i] && mid(w.x0, w.x1) < xs[i + 1])).filter((c) => c.length);
    const nums = parts.filter((c) => c.length > 1 && c.filter((w) => numeric(w.s)).length > 1);
    if (nums.length < 3 || nums.length < parts.length * 0.6) continue;
    const size = median(nums.map((c) => c[0].h));
    const cut = gutters(nums.map((words) => ({ words, x0: words[0].x0, x1: Math.max(...words.map((w) => w.x1)), y0: 0, y1: 0, h: size })), size);
    // "40 years" is one value: a new column has to begin with a number.
    const own = (cut ?? []).slice(1, -1).filter((x) => {
      const right = nums.map((ws) => ws.find((w) => mid(w.x0, w.x1) > x)).filter((w) => !!w);
      return right.filter((w) => numeric(w.s)).length >= right.length * 0.8;
    });
    xs.splice(i + 1, 0, ...own);
  }
}

/** Drop rows and columns without any text. */
export function tidy(g: string[][]): string[][] {
  const rows = g.filter((r) => r.some(Boolean));
  const keep = (rows[0] ?? []).map((_, i) => rows.some((r) => r[i]));
  return rows.map((r) => r.filter((_, i) => keep[i]));
}

/* ---------- tables without lines ---------- */

const numeric = (s: string) => /^[-+−–(<>~≈±]?\s?[€$£]?\s?\d[\d.,'’:/\s]*\s?(?:[%€$£)°]|\p{L}{1,4}\.?)?$/u.test(s);
const colOf = (w: Box | Word, xs: number[]) => {
  let best = 0, most = -Infinity;
  for (let i = 0; i + 1 < xs.length; i++) {
    const o = Math.min(w.x1, xs[i + 1]) - Math.max(w.x0, xs[i]);
    if (o > most + 0.01) {
      most = o;
      best = i;
    }
  }
  return best;
};

/** Text lines in known columns become rows. A line that only goes on with the cells above is added to them. */
function rowsOf(lines: Line[], xs: number[]): string[][] {
  const rows: { cells: string[][]; last: Line }[] = [];
  const gaps = lines.slice(1).map((l, i) => l.y0 - lines[i].y0);
  const wide = median(gaps);
  for (const l of lines) {
    const cells: Word[][] = Array.from({ length: xs.length - 1 }, () => []);
    // A heading across several columns stays in one piece.
    for (const c of chunks(l, 0.6)) {
      const box = { x0: c[0].x0, x1: Math.max(...c.map((w) => w.x1)), y0: 0, y1: 0 };
      const first = colOf(c[0], xs);
      const over = c.filter((w) => colOf(w, xs) !== first);
      if (!over.length) cells[first].push(...c);
      else if (crosses(c, xs)) cells[colOf(box, xs) < first ? colOf(box, xs) : first].push(...c);
      else for (const w of c) cells[colOf(w, xs)].push(w);
    }
    const text = cells.map((c) => lineText(c));
    const prev = rows[rows.length - 1];
    const filled = text.filter(Boolean);
    const gap = prev ? l.y0 - prev.last.y0 : 0;
    const above = prev?.cells.filter((c) => c.length).length ?? 0;
    const goesOn =
      prev && !text[0] && (filled.length < above || (rows.length === 1 && filled.length === above && gap <= l.h * 1.45)) && gap <= Math.max(l.h * 1.55, wide * 1.05) && filled.every((t) => !numeric(t)) && text.every((t, i) => !t || prev.cells[i].length);
    if (goesOn) {
      text.forEach((t, i) => t && prev.cells[i].push(t));
      prev.last = l;
    } else rows.push({ cells: text.map((t) => (t ? [t] : [])), last: l });
  }
  return rows.map((r) => r.cells.map(joinLines));
}
/** Does running text go straight across a column border? */
const crosses = (c: Word[], xs: number[]) => xs.slice(1, -1).some((x) => c.some((w) => w.x0 < x - 1 && w.x1 > x + 1));

/** Strips from top to bottom that (almost) no line writes into: the gaps between columns. */
function gutters(lines: Line[], h: number): number[] | null {
  const x0 = Math.min(...lines.map((l) => l.x0)), x1 = Math.max(...lines.map((l) => l.x1));
  const n = Math.ceil(x1 - x0) + 1;
  const hit = new Uint16Array(n);
  for (const l of lines) {
    const row = new Uint8Array(n);
    for (const w of l.words) row.fill(1, Math.max(0, Math.floor(w.x0 - x0)), Math.min(n, Math.ceil(w.x1 - x0)));
    for (let i = 0; i < n; i++) hit[i] += row[i];
  }
  const allow = Math.floor(lines.length * 0.08);
  const min = Math.max(3, h * (lines.length >= 6 ? 0.45 : 0.9));
  const xs = [x0 - 1];
  for (let i = 0; i < n; ) {
    if (hit[i] > allow) {
      i++;
      continue;
    }
    let j = i;
    while (j < n && hit[j] <= allow) j++;
    // The emptiest part of the strip is the border.
    if (i > 0 && j < n && j - i >= min) xs.push(x0 + mid(i, j));
    i = j;
  }
  xs.push(x1 + 1);
  return xs.length > 2 ? xs : null;
}

export function plainTables(p: PageData, taken: Box[] = []): Table[] {
  const free = p.words.filter((w) => !taken.some((b) => mid(w.x0, w.x1) > b.x0 && mid(w.x0, w.x1) < b.x1 && mid(w.y0, w.y1) > b.y0 && mid(w.y0, w.y1) < b.y1));
  const lines = toLines(free);
  const multi = lines.map((l) => chunks(l).length > 1);
  const out: Table[] = [];
  for (let i = 0; i < lines.length; ) {
    if (!multi[i]) {
      i++;
      continue;
    }
    // Take lines as long as columns go on; up to two single pieces between them may be wrapped cells.
    let end = i;
    const steps: number[] = [];
    for (let j = i + 1; j < lines.length && j - end <= 3; j++) {
      const gap = lines[j].y0 - lines[j - 1].y0;
      const usual = Math.max(median(steps), lines[j].h * 1.3);
      if (gap > usual * 2.6 || taken.some((b) => b.y0 >= lines[j - 1].y0 && b.y1 <= lines[j].y1)) break;
      steps.push(gap);
      if (multi[j]) end = j;
    }
    const t = table(p, lines.slice(i, end + 1));
    if (t) out.push(t);
    i = end + 1;
  }
  return out;
}

function table(p: PageData, block: Line[]): Table | null {
  const rowsWith = block.filter((l) => chunks(l).length > 1);
  if (rowsWith.length < 2) return null;
  const xs = gutters(rowsWith, median(rowsWith.map((l) => l.h)));
  if (!xs) return null;
  finer(block, xs);
  const grid = tidy(rowsOf(block, xs));
  const rows = grid.length, cols = grid[0]?.length ?? 0;
  if (cols < 2 || rows < 2 || (rows < 3 && cols < 3)) return null;
  const full = grid.flat().filter(Boolean);
  if (full.length / (rows * cols) < 0.35) return null;
  // Equations below each other: their signs stand apart, but they are no columns.
  if (cols <= 3 && grid.filter((r) => r.some((c) => /[=⇌→]/.test(c))).length >= rows / 2) return null;
  // Text set in two or three columns, like a newspaper: long pieces everywhere.
  const long = grid[0].map((_, i) => median(grid.map((r) => r[i]).filter(Boolean).map((c) => c.length)));
  if (cols <= 3 && long.filter((n) => n > 28).length >= 2) return null;
  // A list with bullets or numbers in front.
  if (cols === 2 && grid.every((r) => !r[0] || /^(?:[-–•·▪○*]|\(?[\da-z]{1,3}[.)])$/i.test(r[0]))) return null;
  return { page: p.n, box: { x0: xs[0], x1: xs[xs.length - 1], y0: block[0].y0, y1: block[block.length - 1].y1 }, grid, raw: grid, ruled: false, xs };
}

export function pageTables(p: PageData): Table[] {
  const ruled = ruledTables(p);
  return [...ruled, ...plainTables(p, ruled.map((t) => t.box))].sort((a, b) => a.box.y0 - b.box.y0);
}
