/** JSON helpers shared by the views: precise error location, deep key sort, value kinds. */
export function errorOffset(src: string): number {
  let i = 0;
  const ws = () => {
    while (i < src.length && " \t\n\r".includes(src[i])) i++;
  };
  const fail = (): never => {
    throw i;
  };
  const lit = (w: string) => (src.startsWith(w, i) ? (i += w.length) : fail());
  const str = () => {
    i++;
    while (i < src.length && src[i] !== '"') {
      if (src[i] === "\\") {
        if (src[i + 1] === "u") {
          if (!/^[0-9a-fA-F]{4}$/.test(src.slice(i + 2, i + 6))) fail();
          i += 5;
        } else if (src[i + 1] === undefined || !'"\\/bfnrt'.includes(src[i + 1])) fail();
        else i++;
      } else if (src.charCodeAt(i) < 32) fail();
      i++;
    }
    if (src[i] !== '"') fail();
    i++;
  };
  const num = () => {
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(src.slice(i, i + 400));
    if (!m) fail();
    i += m![0].length;
  };
  const val = (): void => {
    ws();
    const c = src[i];
    if (c === "{") {
      i++;
      ws();
      if (src[i] === "}") return void i++;
      for (;;) {
        ws();
        if (src[i] !== '"') fail();
        str();
        ws();
        if (src[i] !== ":") fail();
        i++;
        val();
        ws();
        if (src[i] === ",") { i++; continue; }
        if (src[i] === "}") return void i++;
        fail();
      }
    } else if (c === "[") {
      i++;
      ws();
      if (src[i] === "]") return void i++;
      for (;;) {
        val();
        ws();
        if (src[i] === ",") { i++; continue; }
        if (src[i] === "]") return void i++;
        fail();
      }
    } else if (c === '"') str();
    else if (c === "t") lit("true");
    else if (c === "f") lit("false");
    else if (c === "n") lit("null");
    else if (c === "-" || (c >= "0" && c <= "9")) num();
    else fail();
  };
  try {
    val();
    ws();
    if (i < src.length) fail();
    return -1;
  } catch (e) {
    return typeof e === "number" ? e : -1;
  }
}

export type ParseResult = { ok: true; value: unknown } | { ok: false; line: number; col: number; ch: string | undefined; raw: string };

export function parse(src: string): ParseResult {
  try {
    return { ok: true, value: JSON.parse(src) };
  } catch (e) {
    const found = errorOffset(src);
    const p = found < 0 ? src.length : found;
    const before = src.slice(0, p).split("\n");
    return { ok: false, line: before.length, col: before[before.length - 1].length + 1, ch: src[p], raw: (e as Error).message };
  }
}

export function sortDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (isObj(v)) return Object.fromEntries(Object.keys(v).sort((a, b) => a.localeCompare(b)).map((k) => [k, sortDeep(v[k])]));
  return v;
}

export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

export function kind(v: unknown) {
  return v === null ? "null" : Array.isArray(v) ? "array" : typeof v;
}

/** JSONPath for a key path, quoting where needed: $.a["b c"][0] */
export function pathOf(parts: (string | number)[]) {
  return "$" + parts.map((p) => (typeof p === "number" ? `[${p}]` : /^[A-Za-z_$][\w$]*$/.test(p) ? `.${p}` : `[${JSON.stringify(p)}]`)).join("");
}

export function stats(v: unknown) {
  let nodes = 0;
  let depth = 0;
  const walk = (x: unknown, d: number) => {
    nodes++;
    depth = Math.max(depth, d);
    if (Array.isArray(x)) x.forEach((y) => walk(y, d + 1));
    else if (isObj(x)) Object.values(x).forEach((y) => walk(y, d + 1));
  };
  walk(v, 0);
  return { nodes, depth };
}

/* ---------- Exact formatting ---------- */
const TOKEN = /"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[{}[\],:]/g;

/**
 * Re-indent valid JSON token by token. Going through JSON.parse and JSON.stringify would round long
 * numbers (ids with 17+ digits), turn 1.0 into 1, drop duplicate keys and reorder numeric ones.
 */
export function formatJson(src: string, opt: { indent: string; minify?: boolean; sort?: boolean }): string {
  if (opt.sort) return sortedJson(src, opt);
  const out: string[] = [];
  const nl = (d: number) => (opt.minify ? "" : "\n" + opt.indent.repeat(d));
  let depth = 0;
  let open = false;
  for (const [t] of src.matchAll(TOKEN)) {
    if (t === "}" || t === "]") {
      depth--;
      out.push(open ? t : nl(depth) + t);
      open = false;
      continue;
    }
    if (open) out.push(nl(depth));
    open = false;
    if (t === "{" || t === "[") {
      out.push(t);
      depth++;
      open = true;
    } else if (t === ",") out.push("," + nl(depth));
    else if (t === ":") out.push(opt.minify ? ":" : ": ");
    else out.push(t);
  }
  return out.join("");
}

function sortedJson(src: string, opt: { indent: string; minify?: boolean }) {
  const toks = src.match(TOKEN) ?? [];
  let i = 0;
  const nl = (d: number) => (opt.minify ? "" : "\n" + opt.indent.repeat(d));
  const val = (d: number): string => {
    const t = toks[i++];
    if (t !== "{" && t !== "[") return t;
    const end = t === "{" ? "}" : "]";
    const parts: { k: string; s: string }[] = [];
    while (toks[i] !== end) {
      if (toks[i] === ",") i++;
      if (t === "[") parts.push({ k: "", s: val(d + 1) });
      else {
        const key = toks[i];
        i += 2;
        parts.push({ k: JSON.parse(key), s: `${key}:${opt.minify ? "" : " "}${val(d + 1)}` });
      }
    }
    i++;
    if (!parts.length) return t + end;
    if (t === "{") parts.sort((a, b) => a.k.localeCompare(b.k));
    return t + nl(d + 1) + parts.map((p) => p.s).join("," + nl(d + 1)) + nl(d) + end;
  };
  return val(0);
}

/** True when JavaScript cannot hold this number exactly, so other formats would get a rounded one. */
export function isLossy(raw: string) {
  const n = Number(raw);
  if (!Number.isFinite(n)) return true;
  const digits = (s: string) => s.replace(/^-/, "").replace(/[eE].*$/, "").replace(".", "").replace(/^0+/, "").replace(/0+$/, "");
  const a = digits(raw);
  return a.length > 15 && a !== digits(Number.isInteger(n) && /^-?\d+$/.test(raw) ? BigInt(n).toString() : String(n));
}

/** Things a valid document contains that people want to know about. */
export function inspect(src: string) {
  const lossy: string[] = [];
  const dup: string[] = [];
  const stack: (Set<string> | null)[] = [];
  let depth = 0;
  let prevStr = "";
  for (const [t] of src.matchAll(TOKEN)) {
    const c = t[0];
    if (c === "{") stack.push(new Set());
    else if (c === "[") stack.push(null);
    else if (c === "}" || c === "]") {
      depth = Math.max(depth, stack.length);
      stack.pop();
    }
    else if (c === ":") {
      const seen = stack.at(-1);
      const k = JSON.parse(prevStr) as string;
      if (seen?.has(k) && !dup.includes(k)) dup.push(k);
      seen?.add(k);
    } else if (c === '"') prevStr = t;
    else if (c === "-" || (c >= "0" && c <= "9")) if (t.length > 15 || /[eE]/.test(t)) if (isLossy(t)) lossy.push(t);
  }
  return { lossy, dup, depth };
}
