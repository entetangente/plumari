import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { parseNum } from "@/lib/number";
import { amounts } from "./amounts";

/** A table is a grid of strings. Row 0 is the header when `header` is on. */
export type Grid = string[][];

/* ---------- reading ---------- */

/** Pick the delimiter that splits the first lines into the most equal, non-trivial columns. */
export function detectDelimiter(text: string) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 12);
  let best = ",";
  let score = -1;
  for (const d of ["\t", ";", ",", "|"]) {
    const counts = lines.map((l) => splitLine(l, d).length);
    if (!counts.length || counts[0] < 2) continue;
    const same = counts.filter((c) => c === counts[0]).length;
    const s = same * 10 + counts[0];
    if (s > score) {
      score = s;
      best = d;
    }
  }
  return best;
}
function splitLine(line: string, d: string) {
  return parseCsv(line, d)[0] ?? [];
}

export function parseCsv(src: string, d: string): Grid {
  const rows: Grid = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"' && cell === "") q = true;
    else if (c === d) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return square(rows.filter((r) => r.some((x) => x !== "")));
}

/** Every row gets the same number of cells. */
export function square(g: Grid): Grid {
  const w = g.reduce((m, r) => Math.max(m, r.length), 0);
  return g.map((r) => (r.length === w ? r : [...r, ...Array(w - r.length).fill("")]));
}

const cellText = (v: unknown) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

const exact = (_: string, v: unknown, ctx?: { source?: string }) => (typeof v === "number" && ctx?.source && ctx.source.replace(/\D/g, "").length > 15 ? ctx.source : v);

/** JSON array of objects (or arrays) → grid with a header row. Nested objects become dotted columns. */
export function fromJson(text: string): Grid | null {
  let v: unknown;
  try {
    // Numbers too long for JavaScript (order numbers, ids) stay as they are written.
    v = JSON.parse(text, exact as (this: unknown, k: string, v: unknown) => unknown);
  } catch {
    return null;
  }
  if (v && typeof v === "object" && !Array.isArray(v)) {
    const arr = Object.values(v).find(Array.isArray);
    v = arr ?? [v];
  }
  if (!Array.isArray(v) || !v.length) return null;
  if (v.every(Array.isArray)) return square((v as unknown[][]).map((r) => r.map(cellText)));
  const flat = v.map((r) => flatten(r));
  const cols = [...new Set(flat.flatMap((r) => Object.keys(r)))];
  return [cols, ...flat.map((r) => cols.map((c) => cellText(r[c])))];
}
function flatten(v: unknown, prefix = "", out: Record<string, unknown> = Object.create(null)) {
  if (v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length) for (const [k, x] of Object.entries(v)) flatten(x, prefix ? `${prefix}.${k}` : k, out);
  else out[prefix || "value"] = v;
  return out;
}

/** Markdown table → grid (separator row dropped). */
export function fromMarkdown(text: string): Grid | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith("|"));
  if (lines.length < 2 || !/^\|[\s:|-]+\|?$/.test(lines[1])) return null;
  const row = (l: string) => l.replace(/^\||(?<!\\)\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|").replace(/<br\s*\/?>/gi, "\n"));
  return square([row(lines[0]), ...lines.slice(2).map(row)]);
}

/** Any pasted or opened text: JSON, Markdown table or delimited text. */
export function parseAny(text: string): { grid: Grid; delim: string } {
  const t = text.trim();
  if (t.startsWith("[") || t.startsWith("{")) {
    const g = fromJson(t);
    if (g) return { grid: g, delim: "," };
  }
  if (t.startsWith("|")) {
    const g = fromMarkdown(t);
    if (g) return { grid: g, delim: "," };
  }
  const d = detectDelimiter(text);
  return { grid: parseCsv(text, d), delim: d };
}

/** First sheet of an .xlsx file. Reads shared and inline strings, numbers, booleans and dates. */
export async function fromXlsx(blob: Blob): Promise<Grid> {
  // A few kilobytes can unpack to gigabytes.
  let sum = 0;
  const files = unzipSync(new Uint8Array(await blob.arrayBuffer()), { filter: (f) => { if ((sum += f.originalSize) > 800_000_000) throw new Error("too large"); return true; } });
  const xml = (p: string) => (files[p] ? new DOMParser().parseFromString(strFromU8(files[p]), "application/xml") : null);
  // Some programs write the tags with a namespace prefix, so match by local name.
  const all = (n: Document | Element | null | undefined, tag: string) => [...(n?.getElementsByTagNameNS("*", tag) ?? [])];
  // Reading aids for Japanese text (rPh) are not part of the cell.
  const textOf = (n: Element) => all(n, "t").filter((t) => t.parentElement?.localName !== "rPh").map((t) => t.textContent ?? "").join("");
  const shared = all(xml("xl/sharedStrings.xml"), "si").map(textOf);
  const wb = xml("xl/workbook.xml");
  if (!wb) throw new Error("not a workbook");
  const firstId = all(wb, "sheet")[0]?.getAttribute("r:id");
  const target = all(xml("xl/_rels/workbook.xml.rels"), "Relationship").find((r) => r.getAttribute("Id") === firstId)?.getAttribute("Target");
  const path = target ? "xl/" + target.replace(/^\/?xl\//, "") : "xl/worksheets/sheet1.xml";
  const sheet = xml(path) ?? xml("xl/worksheets/sheet1.xml");
  if (!sheet) return [];

  // Excel stores dates as day counts; only the cell style tells them apart from numbers.
  const styles = xml("xl/styles.xml");
  const custom = new Map(all(styles, "numFmt").map((n) => [n.getAttribute("numFmtId"), n.getAttribute("formatCode") ?? ""]));
  const isDate = all(all(styles, "cellXfs")[0], "xf").map((x) => {
    const id = x.getAttribute("numFmtId") ?? "0";
    const n = Number(id);
    if (custom.has(id)) return /[ymdhs]/i.test(custom.get(id)!.replace(/"[^"]*"|\\.|\[(?!h+\]|m+\]|s+\])[^\]]*\]/gi, "").split(";")[0].replace(/general/i, ""));
    return (n >= 14 && n <= 22) || (n >= 45 && n <= 47);
  });
  const from1904 = /^(1|true)$/.test(all(wb, "workbookPr")[0]?.getAttribute("date1904") ?? "");

  const grid: Grid = [];
  for (const r of all(sheet, "row")) {
    const y = Number(r.getAttribute("r") ?? grid.length + 1) - 1;
    // Excel ends here. A row or column far beyond would fill the memory with empty cells.
    if (!(y >= 0 && y < 1_048_576)) continue;
    const row: string[] = [];
    for (const c of all(r, "c")) {
      const x = colIndex((c.getAttribute("r") ?? "").replace(/\d+/g, "")) ?? row.length;
      if (!(x >= 0 && x < 16_384)) continue;
      const t = c.getAttribute("t");
      const v = all(c, "v")[0]?.textContent ?? "";
      if (t === "s") row[x] = shared[Number(v)] ?? "";
      else if (t === "inlineStr") row[x] = textOf(c);
      else if (t === "b") row[x] = v === "1" ? "true" : "false";
      else if ((!t || t === "n") && v && isDate[Number(c.getAttribute("s") ?? 0)]) row[x] = fromSerial(Number(v), from1904);
      else if ((!t || t === "n") && v) row[x] = plain(v);
      else row[x] = v;
    }
    grid[y] = Array.from(row, (x) => x ?? "");
  }
  return square(Array.from(grid, (r) => r ?? []).filter((r) => r.some((x) => x !== "")));
}

/** Excel writes 0.1 + 0.2 as 0.30000000000000004 and big numbers as 1E+20; show what Excel shows. */
function plain(v: string) {
  const n = Number(v);
  return Number.isFinite(n) && (/e/i.test(v) || v.replace(/\D/g, "").length > 15) ? String(Number(n.toPrecision(15))) : v;
}
function fromSerial(v: number, from1904: boolean) {
  if (!Number.isFinite(v)) return "";
  // Excel counts a 29 February 1900 that never was, so earlier day numbers are off by one.
  const days = from1904 ? v + 1462 : v > 0 && v < 60 && v >= 1 ? v + 1 : v;
  const iso = new Date(Math.round((days - 25569) * 86400) * 1000).toISOString();
  if (v < 1) return iso.slice(11, 19);
  return Number.isInteger(v) ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 19)}`;
}
function colIndex(letters: string) {
  if (!letters) return undefined;
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
export function colName(i: number) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/* ---------- writing ---------- */

const esc = (s: string, d: string) => (s.includes(d) || /["\n\r]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
export const toCsv = (g: Grid, d = ",") => g.map((r) => r.map((c) => esc(c, d)).join(d)).join("\n") + "\n";

export function typed(s: string): unknown {
  const t = s.trim();
  if (t === "") return null;
  if (t === "true" || t === "false") return t === "true";
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(t) && fits(t)) return Number(t);
  return s;
}
/** More than 15 digits do not fit into a JavaScript or Excel number without changing. */
const fits = (s: string) => s.replace(/\D/g, "").replace(/^0+/, "").length <= 15;

const body = (g: Grid, header: boolean) => (header ? g.slice(1) : g);
const columns = (g: Grid, header: boolean, lang: string) => (g[0] ?? []).map((_, i) => column(body(g, header).map((r) => r[i] ?? ""), lang));

/** Two columns with the same name would overwrite each other, so later ones get a number. */
function unique(names: string[]) {
  const seen = new Set<string>();
  return names.map((n) => {
    let x = n;
    for (let i = 2; seen.has(x); i++) x = `${n}_${i}`;
    seen.add(x);
    return x;
  });
}

export function toJson(g: Grid, header: boolean, opts: { types: boolean; shape: "objects" | "arrays"; nest: boolean; lang?: string }) {
  // Columns that hold numbers in any notation (1.234,5 or 1,234.5) become JSON numbers,
  // columns with leading zeros (post codes, article numbers) stay text.
  const cols = opts.types ? columns(g, header, opts.lang ?? "en") : [];
  const conv = (s: string, y: number, i: number) => (!opts.types || cols[i].code ? s : cols[i].nums[y] ?? typed(s));
  const rows = body(g, header).map((r, y) => r.map((c, i) => conv(c, y, i)));
  if (!header || opts.shape === "arrays") return JSON.stringify(header && g.length ? [g[0], ...rows] : rows, null, 2) + "\n";
  const keys = unique((g[0] ?? []).map((k, i) => k.trim() || `col${i + 1}`));
  const out = rows.map((r) => {
    // No prototype: a column called "__proto__" is just a name.
    const o: Record<string, unknown> = Object.create(null);
    keys.forEach((k, i) => {
      const parts = opts.nest ? k.split(".") : [k];
      let cur = o;
      for (const p of parts.slice(0, -1)) {
        if (cur[p] === undefined) cur[p] = Object.create(null);
        if (!cur[p] || typeof cur[p] !== "object") return void (o[k] = r[i]); // "a" and "a.b" side by side
        cur = cur[p] as Record<string, unknown>;
      }
      const last = parts[parts.length - 1];
      if (cur[last] === undefined) cur[last] = r[i];
      else o[k] = r[i];
    });
    return o;
  });
  return JSON.stringify(out, null, 2) + "\n";
}

export function toMarkdown(g: Grid, header: boolean, align: ("l" | "r")[]) {
  if (!g.length) return "";
  const rows = header ? g : [g[0].map((_, i) => colName(i)), ...g];
  const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, "<br>");
  const w = rows[0].map((_, i) => rows.reduce((m, r) => Math.max(m, cell(r[i] ?? "").length), 3));
  const line = (r: string[]) => "| " + r.map((c, i) => (align[i] === "r" ? cell(c).padStart(w[i]) : cell(c).padEnd(w[i]))).join(" | ") + " |";
  const sep = "| " + w.map((n, i) => (align[i] === "r" ? "-".repeat(n - 1) + ":" : "-".repeat(n))).join(" | ") + " |";
  return [line(rows[0]), sep, ...rows.slice(1).map(line)].join("\n") + "\n";
}

/** A table for a LaTeX document. The packages it needs are part of every LaTeX installation. */
export function toLatex(g: Grid, header: boolean, align: ("l" | "r")[]) {
  if (!g.length) return "";
  const signs: Record<string, string> = { "\\": "\\textbackslash{}", "~": "\\textasciitilde{}", "^": "\\textasciicircum{}", "€": "\\texteuro{}", "<": "\\textless{}", ">": "\\textgreater{}", "|": "\\textbar{}" };
  const cell = (s: string) => s.replace(/[\\~^€<>|]|[&%$#_{}]/g, (c) => signs[c] ?? `\\${c}`).replace(/\s*\r?\n\s*/g, " ");
  // A row that starts with "[" would be read as an option of the line break before it.
  const line = (r: string[]) => `  ${r.map(cell).join(" & ").replace(/^\[/, "{[}")} \\\\`;
  const [first, ...rest] = g;
  return ["\\begin{tabular}{" + first.map((_, i) => align[i] ?? "l").join("") + "}", "  \\hline", ...(header ? [line(first), "  \\hline", ...rest.map(line)] : g.map(line)), "  \\hline", "\\end{tabular}"].join("\n") + "\n";
}

const h = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function toHtml(g: Grid, header: boolean) {
  const [first, ...rest] = g;
  const body = (header ? rest : g).map((r) => "    <tr>" + r.map((c) => `<td>${h(c)}</td>`).join("") + "</tr>").join("\n");
  const head = header && first ? `  <thead>\n    <tr>${first.map((c) => `<th>${h(c)}</th>`).join("")}</tr>\n  </thead>\n` : "";
  return `<table>\n${head}  <tbody>\n${body}\n  </tbody>\n</table>\n`;
}

const RESERVED = new Set("all and any as asc between by case check column constraint create cross current_date default delete desc distinct drop else end exists false for foreign from full grant group having in index inner insert interval into is join key left like limit not null offset on or order outer primary references right row rows select set table then to true union unique update user using values when where with".split(" "));
const ident = (s: string, i: number) => {
  const x =
    s.trim().toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w]+/g, "_").replace(/^_+|_+$/g, "") || `col${i + 1}`;
  return /^\d/.test(x) ? `c_${x}` : x;
};
const quoted = (x: string) => (RESERVED.has(x) ? `"${x}"` : x);

export function toSql(g: Grid, header: boolean, table: string, lang = "en") {
  if (!g.length) return "";
  const names = unique(header ? g[0].map(ident) : g[0].map((_, i) => `col${i + 1}`)).map(quoted);
  const cols = columns(g, header, lang);
  const rows = body(g, header);
  const name = quoted(ident(table || "data", 0));
  const sqlType = (c: Column, i: number) => {
    if (c.kind === "integer") return c.nums.some((n) => n != null && Math.abs(n) > 2147483647) ? "BIGINT" : "INTEGER";
    if (c.kind === "date") return rows.some((r) => /:/.test(r[i])) ? "TIMESTAMP" : "DATE";
    return c.kind === "number" ? "NUMERIC" : c.kind === "bool" ? "BOOLEAN" : "TEXT";
  };
  const lit = (s: string, y: number, c: Column) => {
    if (s.trim() === "") return "NULL";
    if (c.nums[y] != null) return numText(c.nums[y]!);
    if (c.kind === "bool") return YES.test(s.trim()) ? "TRUE" : "FALSE";
    return `'${(c.kind === "date" ? dateKey(s) : s).replace(/'/g, "''")}'`;
  };
  const create = `CREATE TABLE ${name} (\n${names.map((n, i) => `  ${n} ${sqlType(cols[i], i)}`).join(",\n")}\n);\n\n`;
  const ins = rows.length ? `INSERT INTO ${name} (${names.join(", ")}) VALUES\n${rows.map((r, y) => `  (${names.map((_, i) => lit(r[i] ?? "", y, cols[i])).join(", ")})`).join(",\n")};\n` : "";
  return create + ins;
}
/** Plain digits without an exponent. */
const numText = (n: number) => (/e/.test(String(n)) ? n.toFixed(Math.abs(n) < 1 ? 20 : 0).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") : String(n));

/** Minimal .xlsx with one sheet. Numbers, amounts, percentages and dates become real Excel values, everything else is text. */
export function toXlsx(g: Grid, header: boolean, lang = "en"): Blob {
  const cols = columns(g, header, lang);
  const read = cols.map((_, i) => amounts(body(g, header).map((r) => r[i] ?? ""), lang));
  // A post code or phone number in the column: then its other digits are no quantities either.
  const codes = cols.map((_, i) => body(g, header).some((r) => isCode((r[i] ?? "").trim())));
  const formats: string[] = [];
  const styleOf = (f: string) => 4 + (formats.includes(f) ? formats.indexOf(f) : formats.push(f) - 1);
  // Control characters are not allowed in XML; Excel would call the whole file damaged.
  const x = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const rows = g
    .map((r, y) => `<row r="${y + 1}">${r.map((c, i) => {
      const ref = `${colName(i)}${y + 1}`;
      const style = header && y === 0 ? ' s="1"' : "";
      if (!(header && y === 0) && c.trim() && !cols[i].code) {
        const col = cols[i];
        const at = y - (header ? 1 : 0), a = read[i][at];
        if (a?.format) return `<c r="${ref}" s="${styleOf(a.format)}"><v>${a.n}</v></c>`;
        // In a column of numbers they all count; between words only what is clearly one.
        const n = col.kind === "integer" || col.kind === "number" ? col.nums[at] : codes[i] ? null : a?.n;
        if (n != null && !/[^\d.,\s'’+−-]/.test(c)) return `<c r="${ref}"><v>${n}</v></c>`;
        const d = col.kind === "date" ? toSerial(dateKey(c)) : NaN;
        if (d >= 61) return `<c r="${ref}" s="${Number.isInteger(d) ? 2 : 3}"><v>${d}</v></c>`;
      }
      return c === "" ? "" : `<c r="${ref}" t="inlineStr"${style}><is><t xml:space="preserve">${x(c)}</t></is></c>`;
    }).join("")}</row>`)
    .join("");
  // Numbers that do not fit their column show up as ####.
  const widths = cols.map((_, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.min(60, Math.max(9, ...g.slice(0, 5000).map((r) => (r[i] ?? "").length)) + 3)}" customWidth="1"/>`).join("");
  const files: Record<string, string> = {
    "[Content_Types].xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="plumari" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${formats.length ? `<numFmts count="${formats.length}">${formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${x(f).replace(/"/g, "&quot;")}"/>`).join("")}</numFmts>` : ""}<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${4 + formats.length}"><xf/><xf fontId="1" applyFont="1"/><xf numFmtId="14" applyNumberFormat="1"/><xf numFmtId="22" applyNumberFormat="1"/>${formats.map((_, i) => `<xf numFmtId="${164 + i}" applyNumberFormat="1"/>`).join("")}</cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml": `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${header ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : ""}<cols>${widths}</cols><sheetData>${rows}</sheetData></worksheet>`,
  };
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
  return new Blob([zip as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

/* ---------- analysis ---------- */

export type ColKind = "empty" | "integer" | "number" | "bool" | "date" | "text";
const DATE = /^(\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?|\d{1,2}\.\d{1,2}\.(\d{2}|\d{4}))$/;
const YES = /^(true|ja|yes)$/i;

function isDay(s: string) {
  if (!DATE.test(s)) return false;
  const [y, m, d] = dateKey(s).slice(0, 10).split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
const toSerial = (iso: string) => Date.parse(iso.replace(" ", "T").replace(/^(\S{10})$/, "$1T00:00") + "Z") / 86400000 + 25569;

/** Digits that name something rather than count it: 01067, 007, +49 151 …, 20-digit order numbers. */
const isCode = (s: string) => /^[+-]?0\d/.test(s) || /^\+[\d\s]{8,}$/.test(s) || (/^[\d\s]+$/.test(s) && !fits(s));
/** Looks like one number: no letters, spaces only between groups of three. */
const isNum = (s: string) => /^\D{0,4}\d[\d.,'’]*(\s\d{3})*([.,]\d+)?\D{0,4}$/.test(s) && !/[a-z]/i.test(s.replace(/EUR|CHF|USD|GBP|Fr\./gi, "")) && fits(s);

/**
 * What a column holds, and its numbers. Whether "1.234" means 1234 or 1.234 is decided by the
 * whole column: one clear value ("0.5", "1.234,50") settles it, otherwise the language does.
 */
export type Column = { kind: ColKind; nums: (number | null)[]; code: boolean };
export function column(values: string[], lang = "en"): Column {
  const vals = values.map((x) => x.trim());
  const v = vals.filter(Boolean);
  const none = () => vals.map(() => null);
  if (!v.length) return { kind: "empty", nums: none(), code: false };
  const code = v.some(isCode) && v.every((x) => /^[+\d\s]+$/.test(x));
  if (code) return { kind: "text", nums: none(), code };
  if (v.every(isNum)) {
    const votes = { de: 0, en: 0 };
    for (const x of v) {
      if (!/[.,]/.test(x)) continue;
      const a = parseNum(x, "de"), b = parseNum(x, "en");
      if (a !== b && !(Number.isNaN(a) && Number.isNaN(b))) continue; // ambiguous
      const seps = x.replace(/[^.,]/g, "");
      const twice = seps.length > 1 && new Set(seps).size === 1;
      const last = seps[seps.length - 1];
      votes[(last === ",") !== twice ? "de" : "en"]++;
    }
    const how = votes.de && !votes.en ? "de" : votes.en && !votes.de ? "en" : lang;
    const nums = vals.map((x) => (x ? parseNum(x, how) : null));
    if (nums.every((n) => n == null || Number.isFinite(n))) return { kind: v.every((x) => /^[+-]?\d+$/.test(x)) ? "integer" : "number", nums, code: false };
  }
  if (v.every((x) => /^(true|false|ja|nein|yes|no)$/i.test(x))) return { kind: "bool", nums: none(), code: false };
  if (v.every(isDay)) return { kind: "date", nums: none(), code: false };
  return { kind: "text", nums: none(), code: false };
}
export const kindOf = (values: string[], lang = "en") => column(values, lang).kind;

export type ColStats = { name: string; kind: ColKind; filled: number; empty: number; unique: number; min?: number; max?: number; sum?: number; mean?: number; median?: number; top: [string, number][]; minText?: string; maxText?: string };

export function stats(g: Grid, header: boolean, lang = "en"): ColStats[] {
  if (!g.length) return [];
  const data = body(g, header);
  return g[0].map((h, i) => {
    const vals = data.map((r) => r[i] ?? "");
    const { kind, nums } = column(vals, lang);
    const filled = vals.filter((x) => x.trim()).length;
    const counts = new Map<string, number>();
    vals.forEach((x) => x.trim() && counts.set(x, (counts.get(x) ?? 0) + 1));
    const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5);
    const s: ColStats = { name: header ? h || colName(i) : colName(i), kind, filled, empty: vals.length - filled, unique: counts.size, top };
    if (kind === "integer" || kind === "number") {
      const ns = nums.filter((x): x is number => x != null).sort((a, b) => a - b);
      s.min = ns[0];
      s.max = ns[ns.length - 1];
      s.sum = Number(ns.reduce((a, b) => a + b, 0).toPrecision(15));
      s.mean = s.sum / ns.length;
      s.median = ns.length % 2 ? ns[(ns.length - 1) / 2] : (ns[ns.length / 2 - 1] + ns[ns.length / 2]) / 2;
    } else if (kind === "date" || kind === "text") {
      const coll = new Intl.Collator(lang, { numeric: true });
      const key = kind === "date" ? dateKey : (x: string) => x;
      const sorted = vals.filter((x) => x.trim()).sort((a, b) => coll.compare(key(a), key(b)));
      s.minText = sorted[0];
      s.maxText = sorted[sorted.length - 1];
    }
    return s;
  });
}

/** Sort body rows by one column; numbers and dates compare as such. */
export function sortBy(g: Grid, header: boolean, col: number, dir: 1 | -1, lang: string): Grid {
  const head = header ? g.slice(0, 1) : [];
  const data = body(g, header);
  const { kind, nums } = column(data.map((r) => r[col] ?? ""), lang);
  const coll = new Intl.Collator(lang, { numeric: true, sensitivity: "base" });
  const rows = data.map((r, y) => ({ r, n: nums[y], s: kind === "date" ? dateKey(r[col] ?? "") : (r[col] ?? "").trim() }));
  rows.sort((a, b) => {
    if (!a.s !== !b.s) return a.s ? -1 : 1; // empty cells always last
    return dir * (a.n != null && b.n != null ? a.n - b.n : coll.compare(a.s, b.s));
  });
  return [...head, ...rows.map((x) => x.r)];
}
function dateKey(s: string) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/.exec(s.trim());
  // Two-digit years: 00 to 69 mean this century, 70 to 99 the last one.
  if (m && m[3].length === 2 && Number(m[3]) >= 70) return `19${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return s.trim();
}

/* ---------- clean up ---------- */

export const cleaners = {
  trim: (g: Grid) => g.map((r) => r.map((c) => c.replace(/\s+/g, " ").trim())),
  emptyRows: (g: Grid) => g.filter((r) => r.some((c) => c.trim())),
  emptyCols: (g: Grid) => {
    const keep = (g[0] ?? []).map((_, i) => g.some((r, y) => y > 0 && (r[i] ?? "").trim()) || !!(g[0][i] ?? "").trim());
    return g.map((r) => r.filter((_, i) => keep[i]));
  },
  dupes: (g: Grid, header: boolean) => {
    const seen = new Set<string>();
    return g.filter((r, y) => {
      if (header && y === 0) return true;
      const k = JSON.stringify(r.map((c) => c.trim()));
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  },
  transpose: (g: Grid) => (g[0] ?? []).map((_, i) => g.map((r) => r[i] ?? "")),
  fillDown: (g: Grid, header: boolean) => {
    const out = g.map((r) => r.slice());
    for (let y = header ? 2 : 1; y < out.length; y++) out[y] = out[y].map((c, i) => (c.trim() ? c : out[y - 1][i]));
    return out;
  },
};

/** How many cells or rows each cleaner would change, so the buttons can say so. */
export function cleanCounts(g: Grid, header: boolean) {
  const eq = (a: Grid, b: Grid) => JSON.stringify(a) === JSON.stringify(b);
  const cells = (a: Grid, b: Grid) => a.reduce((n, r, y) => n + r.filter((c, x) => c !== b[y]?.[x]).length, 0);
  return {
    trim: cells(g, cleaners.trim(g)),
    emptyRows: g.length - cleaners.emptyRows(g).length,
    emptyCols: (g[0]?.length ?? 0) - (cleaners.emptyCols(g)[0]?.length ?? 0),
    dupes: g.length - cleaners.dupes(g, header).length,
    fillDown: cells(g, cleaners.fillDown(g, header)),
    transpose: eq(g, cleaners.transpose(g)) ? 0 : 1,
  };
}
