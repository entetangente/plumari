/**
 * Finds the rows in plain text that has no separators: "Milch 1,29 €" line by line, forms with
 * "Name: …", or addresses with blank lines between them. Small and without imports, because the
 * recognition of pasted text on every page uses it too.
 */
export type Kind = "day" | "date" | "time" | "money" | "amount" | "num" | "text";
export type Rows = { rows: string[][]; /** what the columns hold, when the text does not name them */ kinds?: Kind[]; labels?: string[]; left: number };

export const linesOf = (t: string) => t.split(/\r?\n/).map((l) => l.replace(/\u00a0/g, " ").trimEnd());
const filled = (t: string) => linesOf(t).map((l) => l.trim()).filter(Boolean);

/** Lines without their bullets. "- 5 €" between "+ 3 €" is no bullet, so in front of a number all lines need one. */
export function bare(lines: string[]) {
  const all = lines.every((l) => /^[-*•▪]\s+\S/.test(l));
  return lines.map((l) => l.replace(all ? /^[-*•▪]\s+/ : /^(?:[-*•▪]|\d{1,3}[.)])\s+(?=\D)/, ""));
}

/* ---------- one thing per line, with values at its ends ---------- */

/** Statements also put the sign behind: "84,20-". */
const N = "[-+−]?\\d+(?:[.,’']\\d+)*(?:[-+](?=\\s|$))?";
const CUR = "(?:€|EUR|Euro|CHF|\\$|USD|£|GBP)";
const UNIT = "(?:kg|g|mg|t|ml|cl|dl|l|km|cm|mm|m|m²|qm|s|Sek\\.?|Sekunden?|min|Minuten?|h|Std\\.?|Stk\\.?|Stück|pcs|EL|TL|Pck\\.?|Dosen?|Flaschen?|°C|°F|kWh|W|V|A|x|×|mal)";
const KINDS: [Kind, string][] = [
  ["day", "(?:Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonnabend|Sonntag|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)s?|(?:Mo|Di|Mi|Do|Fr|Sa|So|Mon|Tue|Wed|Thu|Fri|Sat|Sun)\\.?(?=,?\\s+\\d{1,2}:\\d)"],
  ["date", "(?:(?:Mo|Di|Mi|Do|Fr|Sa|So|Mon|Tue|Wed|Thu|Fri|Sat|Sun)\\.?,?\\s+)?(?:\\d{1,2}\\.\\s?\\d{1,2}\\.(?:\\d{4}|\\d{2})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}/\\d{2,4})"],
  ["time", "\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s?(?:[-–]|bis|to)\\s?\\d{1,2}:\\d{2})?(?:\\s?(?:Uhr|am|pm))?"],
  ["money", `${N}\\s?${CUR}|[€$£]\\s?${N}`],
  ["amount", `${N}\\s?${UNIT}`],
  ["num", `${N}\\s?%?`],
];
const AT_START = KINDS.map(([k, r]) => [k, new RegExp(`^(${r})(?:\\s*[:;,|–-]\\s+|\\s+|\\s*[:;,]?$)`, "i")] as const);
const AT_END = KINDS.map(([k, r]) => [k, new RegExp(`(?:^|\\s|:)(${r})$`, "i")] as const);
/** `raw`: as it stood in the line, with what separated it from the text. */
type Cell = { k: Kind; v: string; raw: string };
type Parsed = { head: Cell[]; text: string; tail: Cell[] };

function parse(line: string): Parsed {
  let t = line;
  const head: Cell[] = [], tail: Cell[] = [];
  const next = (list: readonly (readonly [Kind, RegExp])[]) => {
    for (const [k, r] of list) {
      const m = r.exec(t);
      if (m) return { k, m };
    }
    return null;
  };
  for (let hit; head.length < 6 && (hit = next(AT_START)); t = t.slice(hit.m[0].length).trim()) head.push({ k: hit.k, v: hit.m[1].trim(), raw: hit.m[0] });
  for (let hit; tail.length < 8 && (hit = next(AT_END)); t = t.slice(0, hit.m.index).trim()) tail.unshift({ k: hit.k, v: hit.m[1].trim(), raw: hit.m[0] });
  return { head, text: t.replace(/\s*(?:[:;,=]|\.{2,}|…)+$|\s+[|–-]+$/, ""), tail };
}
const value = (k: Kind) => k === "num" || k === "money" || k === "amount";
const same = (a: Kind, b: Kind) => a === b || (value(a) && value(b) && (a === "num" || b === "num"));

/** Values of a line put into the usual columns, or null when one of them has no place there. */
function place(cells: Cell[], cols: Kind[], fromEnd: boolean): string[] | null {
  const out = cols.map(() => "");
  const order = fromEnd ? [...cells].reverse() : cells;
  let at = fromEnd ? cols.length - 1 : 0;
  const step = fromEnd ? -1 : 1;
  for (const c of order) {
    while (at >= 0 && at < cols.length && !same(cols[at], c.k)) at += step;
    if (at < 0 || at >= cols.length) return null;
    out[at] = c.v;
    at += step;
  }
  return out;
}

export function lineRows(text: string): Rows | null {
  const lines = filled(text);
  if (lines.length < 2 || lines.length > 20_000) return null;
  if ([...lines].sort((a, b) => a.length - b.length)[lines.length >> 1].length > 80) return null;
  const all = bare(lines).map(parse);
  const sign = (p: Parsed) => `${p.head.map((c) => (value(c.k) ? "n" : c.k)).join()}|${p.text ? "t" : ""}|${p.tail.map((c) => (value(c.k) ? "n" : c.k)).join()}`;
  const count = new Map<string, number>();
  for (const p of all) count.set(sign(p), (count.get(sign(p)) ?? 0) + 1);
  const [top, n] = [...count].filter(([k]) => k !== "|t|").sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  if (n < 2 || n < lines.length * 0.5) return null;
  const usual = all.filter((p) => sign(p) === top);
  const most = (get: (p: Parsed) => Cell[]) => get(usual[0]).map((_, i) => ((["money", "amount"] as const).find((k) => usual.some((p) => get(p)[i].k === k)) ?? get(usual[0])[i].k));
  const head = most((p) => p.head), tail = most((p) => p.tail);
  const hasText = !!usual[0].text || all.some((p) => p.text);
  const kinds: Kind[] = [...head, ...(hasText ? ["text" as const] : []), ...tail];
  if (kinds.length < 2) return null;
  // A first line of plain words, as many as there are columns, names them.
  const words = lines[0].split(/\s{2,}|\t/).length === kinds.length ? lines[0].split(/\s{2,}|\t/) : lines[0].split(/\s+/);
  const labels = !all[0].head.length && !all[0].tail.length && words.length === kinds.length ? words : undefined;
  const rows = all.slice(labels ? 1 : 0).map((p, i) => {
    // A number too many belongs to the text: "Market 12  -43,17 €", "2 x Butter  4,98 €".
    const inner = { head: [...p.head], tail: [...p.tail] };
    let before = "", after = "";
    let a = place(inner.head, head, false), b = place(inner.tail, tail, true);
    while (hasText && !a && inner.head.length) {
      before = inner.head.pop()!.raw + before;
      a = place(inner.head, head, false);
    }
    while (hasText && !b && inner.tail.length) {
      after += inner.tail.shift()!.raw;
      b = place(inner.tail, tail, true);
    }
    // What does not fit stays whole in the text column, so that nothing gets lost.
    if (!a || !b) return hasText ? [...head.map(() => ""), lines[i + (labels ? 1 : 0)], ...tail.map(() => "")] : [lines[i + (labels ? 1 : 0)], ...kinds.slice(1).map(() => "")];
    return [...a, ...(hasText ? [(before + p.text + after).trim()] : []), ...b];
  });
  return { rows, kinds, labels, left: 0 };
}

/* ---------- "Name: …" ---------- */

const LABEL = /^(?:[-*•▪]\s+)?(\p{L}[^:=\t]{0,38}?)\s*(?::|=)(?:\s+(.*))?$/u;

/** One entry with labels becomes two columns, several entries become a row each. */
export function labelRows(text: string): (Rows & { many: boolean }) | null {
  const lines = linesOf(text).map((l) => l.trim());
  // "t = 5 min, T = 23,4 °C": every line is an entry of its own.
  const within = lines.filter(Boolean).map((l) => l.split(/[,;]\s+/).map((p) => LABEL.exec(p)));
  const keys = within[0]?.map((m) => m?.[1]) ?? [];
  if (within.length >= 2 && keys.length >= 2 && new Set(keys).size === keys.length && within.every((w) => w.length === keys.length && w.every((m, i) => m && m[1] === keys[i])))
    return { many: true, labels: keys as string[], rows: within.map((w) => w.map((m) => (m![2] ?? "").trim())), left: 0 };
  const hits = lines.map((l) => LABEL.exec(l));
  const some = lines.filter(Boolean).length, named = hits.filter(Boolean).length;
  if (named < 2 || named < some * 0.6) return null;
  const entries: Map<string, string>[] = [];
  let now = new Map<string, string>(), last = "", left = 0, gap = false;
  lines.forEach((l, i) => {
    if (!l) return void (gap = true);
    const m = hits[i];
    if (!m) {
      if (last) now.set(last, `${now.get(last)} ${l}`.trim());
      else left++;
      return;
    }
    const key = m[1].trim();
    // The next entry starts when a label comes again, or after a gap with the label all entries begin with.
    if (now.has(key) || (gap && entries.length > 0 && entries[0].keys().next().value === key)) {
      entries.push(now);
      now = new Map();
    }
    gap = false;
    last = key;
    now.set(key, (m[2] ?? "").trim());
  });
  entries.push(now);
  const labels = [...new Set(entries.flatMap((e) => [...e.keys()]))];
  const shared = labels.filter((k) => entries.filter((e) => e.has(k)).length >= entries.length * 0.5).length;
  if (entries.length >= 2 && shared >= 2 && labels.length <= 40) return { many: true, labels, rows: entries.map((e) => labels.map((k) => e.get(k) ?? "")), left };
  return { many: false, rows: entries.flatMap((e) => [...e]), left };
}

/** Addresses and the like: blocks of the same length with a blank line between them. */
export function blockRows(text: string): Rows | null {
  const blocks = linesOf(text).join("\n").split(/\n\s*\n/).map(filled).filter((b) => b.length);
  const n = blocks[0]?.length ?? 0;
  if (blocks.length < 2 || n < 2 || n > 8 || blocks.some((b) => b.length !== n || b.some((l) => l.length > 60 || /[.!?;]$/.test(l)))) return null;
  return { rows: blocks, left: 0 };
}

/** Text in which every line or block clearly is a row, so that a table is worth offering first. */
export function looksLikeRows(t: string): boolean {
  if (t.length > 200_000) return false;
  const lines = filled(t);
  if (lines.length < 3) return false;
  if (lines.length < 5000 && lines.filter((l) => /\S(?: {2,}\S.*){1,}/.test(l)).length >= lines.length * 0.8) return true;
  const labels = labelRows(t);
  if (labels) return labels.many || labels.rows.length >= 3;
  if (blockRows(t)) return true;
  const r = lineRows(t);
  return !!r && r.rows.filter((x) => x.filter(Boolean).length >= 2).length >= Math.max(3, lines.length * 0.7);
}
