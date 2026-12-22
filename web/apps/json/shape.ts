import { isObj } from "./core";

/**
 * Inferred structure of a JSON value. Arrays merge their items, so optional fields and
 * mixed types are found across all records. Used for code types and JSON Schema.
 */
export type Shape =
  | { k: "null" | "bool" | "int" | "num" | "str" | "unknown" }
  | { k: "arr"; of: Shape }
  | { k: "obj"; fields: Map<string, { s: Shape; opt: boolean }>; name?: string }
  | { k: "union"; of: Shape[] };

export function infer(v: unknown): Shape {
  if (v === null) return { k: "null" };
  if (typeof v === "boolean") return { k: "bool" };
  if (typeof v === "number") return { k: Number.isInteger(v) ? "int" : "num" };
  if (typeof v === "string") return { k: "str" };
  if (Array.isArray(v)) return { k: "arr", of: v.length ? v.map(infer).reduce(merge) : { k: "unknown" } };
  if (isObj(v)) return { k: "obj", fields: new Map(Object.entries(v).map(([k, x]) => [k, { s: infer(x), opt: false }])) };
  return { k: "unknown" };
}

export function merge(a: Shape, b: Shape): Shape {
  if (a.k === "unknown") return b;
  if (b.k === "unknown") return a;
  if ((a.k === "int" && b.k === "num") || (a.k === "num" && b.k === "int")) return { k: "num" };
  if (a.k === "obj" && b.k === "obj") {
    const fields = new Map<string, { s: Shape; opt: boolean }>();
    for (const [k, f] of a.fields) {
      const g = b.fields.get(k);
      fields.set(k, g ? { s: merge(f.s, g.s), opt: f.opt || g.opt } : { ...f, opt: true });
    }
    for (const [k, g] of b.fields) if (!a.fields.has(k)) fields.set(k, { ...g, opt: true });
    return { k: "obj", fields };
  }
  if (a.k === "arr" && b.k === "arr") return { k: "arr", of: merge(a.of, b.of) };
  if (a.k === b.k && a.k !== "union") return a;
  const parts = [...(a.k === "union" ? a.of : [a]), ...(b.k === "union" ? b.of : [b])];
  const out: Shape[] = [];
  for (const p of parts) {
    const i = out.findIndex((o) => o.k === p.k || (["int", "num"].includes(o.k) && ["int", "num"].includes(p.k)));
    if (i < 0) out.push(p);
    else out[i] = merge(out[i], p);
  }
  return out.length === 1 ? out[0] : { k: "union", of: out };
}

const pascal = (s: string) => {
  const n = s.replace(/[^\p{L}\p{N}]+(.)?/gu, (_, c) => (c ? c.toUpperCase() : "")).replace(/^./u, (c) => c.toUpperCase());
  return !n ? "Item" : /^\p{Lu}/u.test(n) ? n : `T${n}`;
};
/** Class names Python or TypeScript already use. */
const TAKEN = ["None", "True", "False", "Any", "NotRequired", "TypedDict", "Array", "Object", "Record", "String", "Number", "Boolean", "Date"];
const PY_WORDS = new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(" "));
const singular = (s: string) => (/ies$/.test(s) ? s.slice(0, -3) + "y" : /ses$/.test(s) ? s.slice(0, -2) : /s$/.test(s) && s.length > 3 ? s.slice(0, -1) : `${s}Item`);

/** Give every object a unique type name and return them children first. */
export function nameObjects(root: Shape, rootName = "Root") {
  const used = new Set<string>(TAKEN);
  const order: Extract<Shape, { k: "obj" }>[] = [];
  const visit = (s: Shape, hint: string) => {
    if (s.k === "arr") return visit(s.of, singular(hint));
    if (s.k === "union") return s.of.forEach((x) => visit(x, hint));
    if (s.k !== "obj") return;
    let n = pascal(hint);
    for (let i = 2; used.has(n); i++) n = `${pascal(hint)}${i}`;
    used.add(n);
    s.name = n;
    for (const [k, f] of s.fields) visit(f.s, k);
    order.push(s);
  };
  visit(root, rootName);
  return order;
}

const ident = /^[A-Za-z_$][\w$]*$/;

export function toTypeScript(root: Shape) {
  const objs = nameObjects(root);
  const t = (s: Shape): string => {
    switch (s.k) {
      case "null": return "null";
      case "bool": return "boolean";
      case "int": case "num": return "number";
      case "str": return "string";
      case "unknown": return "unknown";
      case "arr": { const i = t(s.of); return s.of.k === "union" ? `(${i})[]` : `${i}[]`; }
      case "obj": return s.name!;
      case "union": return s.of.map(t).join(" | ");
    }
  };
  const blocks = objs.reverse().map((o) => `export interface ${o.name} {\n${[...o.fields].map(([k, f]) => `  ${ident.test(k) ? k : JSON.stringify(k)}${f.opt ? "?" : ""}: ${t(f.s)};`).join("\n")}\n}`);
  if (root.k !== "obj") blocks.unshift(`export type Root = ${t(root)};`);
  return blocks.join("\n\n") + "\n";
}

export function toZod(root: Shape) {
  const objs = nameObjects(root);
  const z = (s: Shape): string => {
    switch (s.k) {
      case "null": return "z.null()";
      case "bool": return "z.boolean()";
      case "int": return "z.number().int()";
      case "num": return "z.number()";
      case "str": return "z.string()";
      case "unknown": return "z.unknown()";
      case "arr": return `z.array(${z(s.of)})`;
      case "obj": return `${s.name![0].toLowerCase()}${s.name!.slice(1)}Schema`;
      case "union": return s.of.length === 2 && s.of.some((x) => x.k === "null") ? `${z(s.of.find((x) => x.k !== "null")!)}.nullable()` : `z.union([${s.of.map(z).join(", ")}])`;
    }
  };
  const blocks = objs.map((o) => `export const ${z(o)} = z.object({\n${[...o.fields].map(([k, f]) => `  ${ident.test(k) ? k : JSON.stringify(k)}: ${z(f.s)}${f.opt ? ".optional()" : ""},`).join("\n")}\n});`);
  if (root.k !== "obj") blocks.push(`export const rootSchema = ${z(root)};`);
  const rootName = root.k === "obj" ? z(root) : "rootSchema";
  return `import { z } from "zod";\n\n${blocks.join("\n\n")}\n\nexport type Root = z.infer<typeof ${rootName}>;\n`;
}

export function toPython(root: Shape) {
  const objs = nameObjects(root);
  const py = (s: Shape): string => {
    switch (s.k) {
      case "null": return "None";
      case "bool": return "bool";
      case "int": return "int";
      case "num": return "float";
      case "str": return "str";
      case "unknown": return "Any";
      case "arr": return `list[${py(s.of)}]`;
      case "obj": return s.name!;
      case "union": return s.of.map(py).join(" | ");
    }
  };
  const blocks = objs.map((o) => {
    const fields = [...o.fields];
    const ft = (f: { s: Shape; opt: boolean }) => (f.opt ? `NotRequired[${py(f.s)}]` : py(f.s));
    if (fields.every(([k]) => /^[A-Za-z_]\w*$/.test(k) && !k.startsWith("__") && !PY_WORDS.has(k))) return `class ${o.name}(TypedDict):\n${fields.map(([k, f]) => `    ${k}: ${ft(f)}`).join("\n") || "    pass"}`;
    return `${o.name} = TypedDict("${o.name}", {\n${fields.map(([k, f]) => `    ${JSON.stringify(k)}: ${ft(f)},`).join("\n")}\n})`;
  });
  if (root.k !== "obj") blocks.push(`Root = ${py(root)}`);
  return `from typing import Any, NotRequired, TypedDict\n\n\n${blocks.join("\n\n\n")}\n`;
}

export function toGo(root: Shape) {
  const objs = nameObjects(root);
  const go = (s: Shape): string => {
    switch (s.k) {
      case "bool": return "bool";
      case "int": return "int64";
      case "num": return "float64";
      case "str": return "string";
      case "arr": return `[]${go(s.of)}`;
      case "obj": return s.name!;
      case "union": {
        const rest = s.of.filter((x) => x.k !== "null");
        return rest.length === 1 ? `*${go(rest[0])}` : "any";
      }
      default: return "any";
    }
  };
  const field = (k: string) => pascal(k).replace(/Id$/, "ID").replace(/Url$/, "URL");
  const blocks = objs.reverse().map((o) => {
    const names = new Set<string>();
    const uniq = (k: string) => {
      let n = field(k);
      for (let i = 2; names.has(n); i++) n = `${field(k)}${i}`;
      names.add(n);
      return n;
    };
    const rows = [...o.fields].map(([k, f]) => [uniq(k), go(f.s), `\`json:"${k}${f.opt ? ",omitempty" : ""}"\``]);
    const w0 = Math.max(0, ...rows.map((r) => r[0].length));
    const w1 = Math.max(0, ...rows.map((r) => r[1].length));
    return `type ${o.name} struct {\n${rows.map((r) => `\t${r[0].padEnd(w0)} ${r[1].padEnd(w1)} ${r[2]}`).join("\n")}\n}`;
  });
  if (root.k !== "obj") blocks.unshift(`type Root ${go(root)}`);
  return `package main\n\n${blocks.join("\n\n")}\n`;
}

/** JSON Schema (2020-12) that the sample satisfies. */
export function toSchema(root: Shape) {
  const js = (s: Shape): Record<string, unknown> => {
    switch (s.k) {
      case "null": return { type: "null" };
      case "bool": return { type: "boolean" };
      case "int": return { type: "integer" };
      case "num": return { type: "number" };
      case "str": return { type: "string" };
      case "unknown": return {};
      case "arr": return { type: "array", items: js(s.of) };
      case "obj": {
        const req = [...s.fields].filter(([, f]) => !f.opt).map(([k]) => k);
        return { type: "object", properties: Object.fromEntries([...s.fields].map(([k, f]) => [k, js(f.s)])), ...(req.length ? { required: req } : {}) };
      }
      case "union": {
        const simple = s.of.every((x) => !["arr", "obj", "union", "unknown"].includes(x.k));
        return simple ? { type: s.of.map((x) => (js(x).type as string)) } : { anyOf: s.of.map(js) };
      }
    }
  };
  return { $schema: "https://json-schema.org/draft/2020-12/schema", ...js(root) };
}
