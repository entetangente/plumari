import { strToU8 } from "fflate";
import { fromJson, fromXlsx, parseAny, square, toCsv, toJson, toXlsx, column, type Grid } from "@/apps/table/lib";
import { toToml, toXml, toYaml } from "@/apps/json/convert";
import { fileText } from "@/lib/utils";
import type { Doc } from "./doc";
import { bareName, ConvertError, MIME, type Done, type Note, type Target, type Work } from "./formats";
import { ODF_NS, odf, odfText, writeDoc } from "./write-doc";
import { unzip } from "./read-doc";

/** Tables, structured data and subtitles. */
const text = (s: string, to: Target) => new Blob([to === "csv" || to === "tsv" ? `\uFEFF${s}` : s], { type: `${MIME[to]};charset=utf-8` });

async function fromOds(blob: Blob): Promise<{ grid: Grid; sheets: number }> {
  const files = await unzip(blob);
  const x = files["content.xml"] && new DOMParser().parseFromString(new TextDecoder().decode(files["content.xml"]), "application/xml");
  if (!x) throw new ConvertError("read");
  const all = (n: Document | Element, t: string) => [...n.getElementsByTagNameNS("*", t)];
  const get = (n: Element, a: string) => [...n.attributes].find((k) => k.localName === a)?.value ?? "";
  const tables = all(x, "table").filter((t) => t.parentElement?.localName === "spreadsheet");
  const full = (g: Grid) => { while (g.length && g.at(-1)!.every((c) => !c)) g.pop(); return g; };
  const read = (t: Element) => {
    const g: Grid = [];
    for (const r of all(t, "table-row")) {
      const row: string[] = [];
      for (const c of r.children) {
        if (!/table-cell$/.test(c.localName)) continue;
        const p = [...c.children].filter((k) => k.localName === "p").map((k) => k.textContent ?? "").join("\n");
        const v = get(c, "value-type") === "float" ? get(c, "value") : get(c, "value-type") === "date" ? get(c, "date-value").replace("T00:00:00", "") : p;
        for (let i = Math.min(2000, +get(c, "number-columns-repeated") || 1); i > 0; i--) row.push(v || p);
      }
      while (row.length && !row.at(-1)) row.pop();
      // Empty rows up to the end of the sheet are one element that repeats a million times.
      for (let i = row.length ? Math.min(100_000, +get(r, "number-rows-repeated") || 1) : Math.min(50, +get(r, "number-rows-repeated") || 1); i > 0; i--) g.push([...row]);
    }
    return full(g);
  };
  const grids = tables.map(read);
  return { grid: square(grids.find((g) => g.length) ?? []), sheets: grids.filter((g) => g.length).length };
}

function toOds(g: Grid, lang: string): Blob {
  const kinds = g[0].map((_, i) => column(g.slice(1).map((r) => r[i] ?? ""), lang));
  const rows = g.map((r, y) => `<table:table-row>${r.map((c, i) => {
    const n = y ? kinds[i].nums[y - 1] : null;
    if (n != null && !kinds[i].code) return `<table:table-cell office:value-type="float" office:value="${n}"><text:p>${odfText(c)}</text:p></table:table-cell>`;
    return c ? `<table:table-cell office:value-type="string">${c.split("\n").map((l) => `<text:p>${odfText(l)}</text:p>`).join("")}</table:table-cell>` : "<table:table-cell/>";
  }).join("")}</table:table-row>`).join("");
  return new Blob([odf(MIME.ods, `<?xml version="1.0" encoding="UTF-8"?>\n<office:document-content ${ODF_NS}><office:body><office:spreadsheet><table:table table:name="${lang === "de" ? "Tabelle1" : "Sheet1"}">${rows}</table:table></office:spreadsheet></office:body></office:document-content>`) as BlobPart], { type: MIME.ods });
}

/** Elements as objects, repeated ones as lists, attributes with @. */
export function fromXml(src: string): unknown {
  const doc = new DOMParser().parseFromString(src, "application/xml");
  if (doc.querySelector("parsererror")) throw new ConvertError("read");
  const read = (e: Element): unknown => {
    const out: Record<string, unknown> = {};
    for (const a of e.attributes) if (!/^xmlns(:|$)/.test(a.name)) out[`@${a.name}`] = a.value;
    for (const k of e.children) {
      const v = read(k), old = out[k.nodeName];
      if (!Object.hasOwn(out, k.nodeName)) Object.defineProperty(out, k.nodeName, { value: v, enumerable: true, writable: true, configurable: true });
      else if (Array.isArray(old) && lists.has(old)) old.push(v);
      else { const l = [old, v]; lists.add(l); out[k.nodeName] = l; }
    }
    const t = [...e.childNodes].filter((n) => n.nodeType === 3 || n.nodeType === 4).map((n) => n.textContent).join("").trim();
    if (!Object.keys(out).length) return t;
    if (t) out["#text"] = t;
    return out;
  };
  const lists = new WeakSet<object>();
  const root = doc.documentElement, v = read(root);
  // plumari's own wrapper around something without a name.
  if (root.nodeName === "root") return v && typeof v === "object" && Object.keys(v).length === 1 && "item" in v ? (Array.isArray(v.item) ? v.item : [v.item]) : v;
  return { [root.nodeName]: v };
}

const isTable = (v: unknown): boolean => Array.isArray(v) && v.length > 0 && v.every((x) => x && typeof x === "object");
/** The list inside a file: { "customers": [ … ] } is a table too. */
function rowsIn(v: unknown): unknown[] | null {
  for (let i = 0; i < 4; i++) {
    if (isTable(v)) return v as unknown[];
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    const list = Object.values(v).filter((x) => x && typeof x === "object");
    if (list.length !== 1) return i === 0 && !list.length && Object.keys(v).length ? [v] : null;
    v = list[0];
  }
  return null;
}

export async function table(w: Work): Promise<Done> {
  const notes: Note[] = [], { ext } = w.known;
  let grid: Grid;
  if (/^xls[xm]$/.test(ext)) {
    const files = await unzip(w.blob);
    if (Object.keys(files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).length > 1) notes.push("sheet");
    grid = await fromXlsx(w.blob).catch(() => { throw new ConvertError("read"); });
  } else if (ext === "ods") {
    const o = await fromOds(w.blob);
    if (o.sheets > 1) notes.push("sheet");
    grid = o.grid;
  } else grid = parseAny(await fileText(w.blob)).grid;
  if (!grid.length || !grid[0].length) throw new ConvertError("shape");
  return { files: [{ name: "", blob: await fromGrid(grid, w) }], notes };
}

async function fromGrid(g: Grid, w: Work): Promise<Blob> {
  const { to, lang } = w;
  if (to === "xlsx") return toXlsx(g, true, lang);
  if (to === "ods") return toOds(g, lang);
  // Excel splits a CSV at the sign its language uses.
  if (to === "csv") return text(toCsv(g, lang === "de" ? ";" : ","), to);
  if (to === "tsv") return text(toCsv(g, "\t"), to);
  if (/^(pdf|docx|html|md)$/.test(to)) {
    const d: Doc = { title: bareName(w.name), notes: new Set(), blocks: [{ t: "table", header: g.length > 1, rows: g.map((r) => r.map((c) => (c ? [{ s: c }] : []))) }] };
    return writeDoc(d, to, lang);
  }
  const json = toJson(g, true, { types: true, shape: "objects", nest: false, lang });
  return to === "json" ? text(json.endsWith("\n") ? json : `${json}\n`, to) : tree(JSON.parse(json), to, w);
}

async function tree(v: unknown, to: Target, w: Work): Promise<Blob> {
  if (to === "json") return text(`${JSON.stringify(v, null, 2)}\n`, to);
  if (to === "yaml") return text(toYaml(v), to);
  if (to === "xml") return text(toXml(v), to);
  if (to === "toml") return text(toToml(v), to);
  const rows = rowsIn(v), g = rows && fromJson(JSON.stringify(rows));
  if (!g) throw new ConvertError("shape");
  return fromGrid(g, w);
}

export async function data(w: Work): Promise<Done> {
  const src = await fileText(w.blob), { ext } = w.known;
  let v: unknown;
  try {
    if (/json$/.test(ext)) v = JSON.parse(src.replace(/^\uFEFF/, ""));
    else if (/^ya?ml$/.test(ext)) v = (await import("yaml")).parse(src, { maxAliasCount: 1000 });
    else if (ext === "toml") v = JSON.parse(JSON.stringify((await import("smol-toml")).parse(src), (_, x) => (typeof x === "bigint" ? Number(x) : x)));
    else v = fromXml(src);
  } catch {
    throw new ConvertError("read");
  }
  return { files: [{ name: "", blob: await tree(v, w.to, w) }], notes: [] };
}

/* ---------- Subtitles ---------- */
type Cue = { from: string; to: string; lines: string[] };
export function cues(src: string): Cue[] {
  const t = "(?:(\\d{1,3}):)?(\\d{1,2}):(\\d{2})[.,](\\d{1,3})", re = new RegExp(`^\\s*${t}\\s*-->\\s*${t}`);
  const time = (h: string | undefined, m: string, s: string, ms: string) => `${(h ?? "0").padStart(2, "0")}:${m.padStart(2, "0")}:${s}.${ms.padEnd(3, "0")}`;
  const out: Cue[] = [];
  for (const part of src.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split(/\n[ \t]*\n/)) {
    const l = part.split("\n"), i = l.findIndex((x) => re.test(x));
    if (i < 0) continue;
    const m = re.exec(l[i])!;
    out.push({ from: time(m[1], m[2], m[3], m[4]), to: time(m[5], m[6], m[7], m[8]), lines: l.slice(i + 1).filter((x) => x.trim()) });
  }
  return out;
}
export async function subs(w: Work): Promise<Done> {
  const c = cues(await fileText(w.blob));
  if (!c.length) throw new ConvertError("read");
  const bare = (l: string) => l.replace(/<[^<>]*>/g, "").replace(/\{\\[^{}]*\}/g, "");
  const s = w.to === "vtt" ? `WEBVTT\n\n${c.map((q) => `${q.from} --> ${q.to}\n${q.lines.join("\n")}\n`).join("\n")}`
    : w.to === "srt" ? c.map((q, i) => `${i + 1}\n${q.from.replace(".", ",")} --> ${q.to.replace(".", ",")}\n${q.lines.map((l) => l.replace(/<\/?(?!\/?[biu]>)[^<>]*>/g, "")).join("\n")}\n`).join("\n")
    : `${c.map((q) => q.lines.map(bare).join("\n")).join("\n")}\n`;
  return { files: [{ name: "", blob: new Blob([strToU8(s) as BlobPart], { type: `${MIME[w.to]};charset=utf-8` }) }], notes: [] };
}
