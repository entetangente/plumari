import { csvCell, parseCsv } from "@/lib/csv";
import { isObj, isLossy } from "./core";

/** A double-quoted string that YAML and TOML both accept: JSON plus escapes for invisible characters. */
const quoted = (s: string) => JSON.stringify(s).replace(/[\u007f-\u009f\u2028\u2029\ufeff\ufffe\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);

/* ---------- YAML ---------- */
const Y_RESERVED = /^(true|false|null|yes|no|on|off|y|n|~|<<|=|[+-]?\.inf|\.nan)$/i;
function yStr(s: string) {
  const plain =
    s !== "" &&
    !Y_RESERVED.test(s) &&
    // indicators at the start, anything that could be read as a number or a date
    !/^[\s\-?:,[\]{}#&*!|>'"%@`]/.test(s) &&
    !/^[+-]?\.?\d/.test(s) &&
    // "key: value" and " # comment" inside, a colon or space at the end
    !/:(\s|$)|\s#|\s$/.test(s) &&
    !/[\u0000-\u001f\u007f-\u009f\u2028\u2029\ufeff\ufffe\uffff\ud800-\udfff]/.test(s.replace(/[\ud800-\udbff][\udc00-\udfff]/g, ""));
  return plain ? s : quoted(s);
}
function yScalar(v: unknown) {
  if (v === null) return "null";
  if (typeof v === "string") return yStr(v);
  return String(v);
}
function yLines(v: unknown, d: number): string[] {
  const pad = "  ".repeat(d);
  const empty = (x: unknown) => (Array.isArray(x) ? x.length === 0 : isObj(x) ? Object.keys(x).length === 0 : true);
  const inline = (x: unknown) => (Array.isArray(x) ? "[]" : isObj(x) ? "{}" : yScalar(x));
  if (Array.isArray(v)) {
    return v.flatMap((item) => {
      if (empty(item)) return [`${pad}- ${inline(item)}`];
      const lines = yLines(item, d + 1);
      lines[0] = `${pad}- ${lines[0].slice(pad.length + 2)}`;
      return lines;
    });
  }
  if (isObj(v)) {
    return Object.entries(v).flatMap(([k, x]) => {
      const key = yStr(k);
      if (empty(x)) return [`${pad}${key}: ${inline(x)}`];
      return [`${pad}${key}:`, ...yLines(x, d + 1)];
    });
  }
  return [pad + yScalar(v)];
}
export const toYaml = (v: unknown) => ((Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length) ? (Array.isArray(v) ? "[]" : "{}") : yLines(v, 0).join("\n")) + "\n";

/* ---------- TOML ---------- */
const tKey = (k: string) => (/^[A-Za-z0-9_-]+$/.test(k) ? k : quoted(k));
function tVal(v: unknown): string {
  if (v === null) return '""';
  if (typeof v === "string") return quoted(v);
  // Whole numbers beyond 64 bit are only valid as floats.
  if (typeof v === "number") return Number.isInteger(v) && Math.abs(v) >= 2 ** 63 && !String(v).includes("e") ? `${v}.0` : String(v);
  if (typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return `[${v.map(tVal).join(", ")}]`;
  if (isObj(v)) return `{ ${Object.entries(v).map(([k, x]) => `${tKey(k)} = ${tVal(x)}`).join(", ")} }`;
  return '""';
}
function tTable(obj: Record<string, unknown>, path: string[]): string[] {
  const out: string[] = [];
  const tables: [string, Record<string, unknown>][] = [];
  const aots: [string, Record<string, unknown>[]][] = [];
  for (const [k, v] of Object.entries(obj)) {
    if (v === null) out.push(`# ${tKey(k)} = null (TOML has no null)`);
    else if (isObj(v)) tables.push([k, v]);
    else if (Array.isArray(v) && v.length && v.every(isObj)) aots.push([k, v as Record<string, unknown>[]]);
    else out.push(`${tKey(k)} = ${tVal(v)}`);
  }
  for (const [k, v] of tables) {
    const p = [...path, k];
    out.push("", `[${p.map(tKey).join(".")}]`, ...tTable(v, p));
  }
  for (const [k, arr] of aots) {
    const p = [...path, k];
    for (const item of arr) out.push("", `[[${p.map(tKey).join(".")}]]`, ...tTable(item, p));
  }
  return out;
}
export const toToml = (v: unknown) => tTable(isObj(v) ? v : { items: v }, []).join("\n").replace(/^\n+/, "") + "\n";

/* ---------- XML ---------- */
const xEsc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "\ufffd").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\r/g, "&#13;");
const xName = (k: string) => {
  const n = k.replace(/[^\p{L}\p{N}_.-]/gu, "_");
  return /^[\p{L}_]/u.test(n) ? n : `_${n}`;
};
function xNode(name: string, v: unknown, d: number): string[] {
  const pad = "  ".repeat(d);
  if (Array.isArray(v)) // A list inside a list gets its own level, otherwise the two would run together.
    return v.flatMap((x) => (Array.isArray(x) ? [`${pad}<${name}>`, ...xNode("item", x, d + 1), `${pad}</${name}>`] : xNode(name, x, d)));
  if (isObj(v)) {
    const kids = Object.entries(v).flatMap(([k, x]) => xNode(xName(k), x, d + 1));
    return kids.length ? [`${pad}<${name}>`, ...kids, `${pad}</${name}>`] : [`${pad}<${name}/>`];
  }
  if (v === null) return [`${pad}<${name}/>`];
  return [`${pad}<${name}>${xEsc(String(v))}</${name}>`];
}
export function toXml(v: unknown) {
  const body = Array.isArray(v) ? ["<root>", ...xNode("item", v, 1), "</root>"] : xNode("root", v, 0);
  return ['<?xml version="1.0" encoding="UTF-8"?>', ...body].join("\n") + "\n";
}

/* ---------- CSV ---------- */
function flatten(v: unknown, prefix = "", out: Record<string, unknown> = {}) {
  if (isObj(v) && Object.keys(v).length) for (const [k, x] of Object.entries(v)) flatten(x, prefix ? `${prefix}.${k}` : k, out);
  else if (prefix || !isObj(v)) out[prefix || "value"] = Array.isArray(v) ? JSON.stringify(v) : v;
  return out;
}
const cEsc = (x: unknown, sep: string) => csvCell(x == null ? "" : typeof x === "object" ? JSON.stringify(x) : String(x), sep);
export function toCsv(v: unknown, sep = ",") {
  const rows = (Array.isArray(v) ? v : isObj(v) ? [v] : [v]).map((r) => flatten(r));
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return [cols.map((c) => cEsc(c, sep)).join(sep), ...rows.map((r) => cols.map((c) => cEsc(Object.hasOwn(r, c) ? r[c] : null, sep)).join(sep))].join("\n") + "\n";
}

/** Does a value contain null somewhere TOML would have to replace it? */
export function hasInnerNull(v: unknown, inArray = false): boolean {
  if (v === null) return inArray;
  if (Array.isArray(v)) return v.some((x) => hasInnerNull(x, true));
  return isObj(v) && Object.values(v).some((x) => hasInnerNull(x, inArray));
}

/** CSV → array of objects, used when a table lands in the JSON app. Numbers and booleans are typed. */
export function csvToJson(text: string) {
  const [head, ...body] = parseCsv(text);
  if (!head) return [];
  const names: string[] = [];
  head.forEach((h, i) => {
    const base = h.trim() || `column_${i + 1}`;
    let n = base;
    for (let k = 2; names.includes(n); k++) n = `${base}_${k}`;
    names.push(n);
  });
  // Codes with leading zeros and numbers too long to hold exactly (IBAN parts, ids) stay text.
  const typed = (s: string) => (s === "" ? null : s === "true" ? true : s === "false" ? false : /^-?(0|[1-9]\d*)(\.\d+)?$/.test(s) && !isLossy(s) ? Number(s) : s);
  return body.map((r) => Object.fromEntries(names.map((h, i) => [h, typed(r[i] ?? "")])));
}
