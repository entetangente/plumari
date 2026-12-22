import { isObj, pathOf } from "./core";
import { same } from "./diff";

/**
 * JSONPath after RFC 9535: $ . .. * [n] [-1] [a:b:step] ['k'] [0,2] [?(@.x > 1)] [?(@.tag)] with
 * &&, ||, !, brackets and length(). Extra: =~ /regex/. Not supported: match(), search(), count().
 * Returns each match with its path so the tree can point at it.
 */
type Seg = { t: "child"; keys: (string | number)[] } | { t: "wild" } | { t: "slice"; a?: number; b?: number; step: number } | { t: "filter"; f: (v: unknown, root: unknown) => boolean } | { t: "deep"; seg: Seg };
export type Match = { path: (string | number)[]; value: unknown };

export class QueryError extends Error {}

/** Text of a quoted name or string, with backslash escapes resolved. */
function unquote(s: string) {
  return s.slice(1, -1).replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, c: string) => (c[0] === "u" && c.length === 5 ? String.fromCharCode(parseInt(c.slice(1), 16)) : (({ n: "\n", t: "\t", r: "\r", b: "\b", f: "\f" }) as Record<string, string>)[c] ?? c));
}

type Ctx = (v: unknown, root: unknown) => unknown;
const NOTHING = Symbol("nothing");

/** End of a path like @.a['b c'][0] that starts at i. */
function pathEnd(s: string, i: number) {
  i++;
  for (;;) {
    if (s[i] === "[") {
      const j = closing(s, i);
      if (j < 0) throw new QueryError(s.slice(i));
      i = j + 1;
    } else if (s[i] === ".") {
      const m = /^\.{1,2}(?:\*|[^\s.[\]()<>=!&|,'"]+)?/.exec(s.slice(i))!;
      i += m[0].length;
    } else return i;
  }
}

/** Index of the "]" that closes the "[" at i, skipping quoted text; -1 when there is none. */
function closing(q: string, i: number) {
  let depth = 0;
  let inStr: string | null = null;
  for (; i < q.length; i++) {
    const c = q[i];
    if (inStr) {
      if (c === "\\") i++;
      else if (c === inStr) inStr = null;
    } else if (c === "'" || c === '"') inStr = c;
    else if (c === "[") depth++;
    else if (c === "]" && --depth === 0) return i;
  }
  return -1;
}

function compileFilter(src: string): (v: unknown, root: unknown) => boolean {
  let i = 0;
  const ws = () => {
    while (/\s/.test(src[i] ?? "")) i++;
  };
  const eat = (t: string) => {
    ws();
    if (!src.startsWith(t, i)) return false;
    i += t.length;
    return true;
  };
  const fail = (): never => {
    throw new QueryError(src.slice(i) || src);
  };
  const first = (start: string, rest: string): Ctx => {
    const segs = tokenize("$" + rest);
    return (v, root) => {
      const m = walk(start === "@" ? v : root, segs, root);
      return m.length ? m[0].value : NOTHING;
    };
  };
  const operand = (): { get: Ctx; path: boolean } => {
    ws();
    const c = src[i];
    if (c === "@" || c === "$") {
      const e = pathEnd(src, i);
      const p = src.slice(i + 1, e);
      i = e;
      return { get: first(c, p), path: true };
    }
    if (c === "'" || c === '"') {
      const m = /^(['"])(?:\\.|(?!\1)[^\\])*\1/.exec(src.slice(i));
      if (!m) return fail();
      i += m[0].length;
      const t = unquote(m[0]);
      return { get: () => t, path: false };
    }
    if (eat("length(")) {
      const o = operand();
      if (!eat(")")) fail();
      return {
        get: (v, r) => {
          const x = o.get(v, r);
          return typeof x === "string" ? [...x].length : Array.isArray(x) ? x.length : isObj(x) ? Object.keys(x).length : NOTHING;
        },
        path: false,
      };
    }
    const m = /^(?:-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)(?![\w.])/.exec(src.slice(i));
    if (!m) return fail();
    i += m[0].length;
    const t = JSON.parse(m[0]) as unknown;
    return { get: () => t, path: false };
  };
  const compare = (): ((v: unknown, r: unknown) => boolean) => {
    const l = operand();
    ws();
    const op = /^(==|!=|<=|>=|=~|<|>)/.exec(src.slice(i))?.[1];
    if (!op) {
      if (!l.path) return fail();
      return (v, r) => l.get(v, r) !== NOTHING;
    }
    i += op.length;
    if (op === "=~") {
      ws();
      const m = /^\/((?:\\.|[^/\\])+)\/([imsu]*)/.exec(src.slice(i));
      if (!m) return fail();
      i += m[0].length;
      let re: RegExp;
      try {
        re = new RegExp(m[1], m[2]);
      } catch {
        throw new QueryError(m[0]);
      }
      return (v, r) => {
        const x = l.get(v, r);
        return (typeof x === "string" || typeof x === "number") && re.test(String(x));
      };
    }
    const right = operand();
    // Only numbers compare with numbers and text with text, so "10" > 5 is not a match by accident.
    const less = (a: unknown, b: unknown) => (typeof a === "number" && typeof b === "number") || (typeof a === "string" && typeof b === "string") ? a < b : false;
    return (v, r) => {
      const a = l.get(v, r);
      const b = right.get(v, r);
      switch (op) {
        case "==": return same(a, b);
        case "!=": return !same(a, b);
        case "<": return less(a, b);
        case ">": return less(b, a);
        case "<=": return less(a, b) || same(a, b);
        default: return less(b, a) || same(a, b);
      }
    };
  };
  const unary = (): ((v: unknown, r: unknown) => boolean) => {
    ws();
    if (src[i] === "!" && src[i + 1] !== "=") {
      i++;
      const f = unary();
      return (v, r) => !f(v, r);
    }
    if (eat("(")) {
      const f = or();
      if (!eat(")")) fail();
      return f;
    }
    return compare();
  };
  const and = () => {
    const fs = [unary()];
    while (eat("&&")) fs.push(unary());
    return (v: unknown, r: unknown) => fs.every((f) => f(v, r));
  };
  const or = (): ((v: unknown, r: unknown) => boolean) => {
    const fs = [and()];
    while (eat("||")) fs.push(and());
    return (v, r) => fs.some((f) => f(v, r));
  };
  const f = or();
  ws();
  if (i < src.length) fail();
  return f;
}

function parseBracket(inner: string): Seg {
  inner = inner.trim();
  if (inner === "*") return { t: "wild" };
  if (inner.startsWith("?")) return { t: "filter", f: compileFilter(inner.slice(1).trim()) };
  const sl = /^(-?\d+)?\s*:\s*(-?\d+)?\s*(?::\s*(-?\d+)?)?$/.exec(inner);
  if (sl) return { t: "slice", a: sl[1] ? +sl[1] : undefined, b: sl[2] ? +sl[2] : undefined, step: sl[3] ? +sl[3] : 1 };
  const parts = inner.match(/(?:'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|[^,'"])+/g) ?? [];
  const keys = parts.map((p) => {
    p = p.trim();
    if (/^-?\d+$/.test(p)) return +p;
    if (/^(['"])[\s\S]*\1$/.test(p) && p.length > 1) return unquote(p);
    throw new QueryError(p);
  });
  if (!keys.length) throw new QueryError("[]");
  return { t: "child", keys };
}

function tokenize(q: string): Seg[] {
  q = q.trim();
  if (!q.startsWith("$")) q = q.startsWith(".") || q.startsWith("[") ? "$" + q : "$." + q;
  const segs: Seg[] = [];
  let i = 1;
  while (i < q.length) {
    let deep = false;
    if (q.startsWith("..", i)) {
      deep = true;
      i += 2;
    } else if (q[i] === ".") i++;
    let seg: Seg;
    if (q[i] === "[") {
      const j = closing(q, i);
      if (j < 0) throw new QueryError(q.slice(i));
      seg = parseBracket(q.slice(i + 1, j));
      i = j + 1;
    } else {
      const m = /^(\*|[^.[\s]+)/.exec(q.slice(i));
      if (!m) throw new QueryError(q.slice(i));
      seg = m[1] === "*" ? { t: "wild" } : { t: "child", keys: [m[1]] };
      i += m[1].length;
    }
    segs.push(deep ? { t: "deep", seg } : seg);
  }
  return segs;
}

function children(v: unknown): [string | number, unknown][] {
  if (Array.isArray(v)) return v.map((x, i) => [i, x]);
  if (isObj(v)) return Object.entries(v);
  return [];
}

function apply(seg: Seg, m: Match, root: unknown): Match[] {
  const { value: v, path } = m;
  switch (seg.t) {
    case "child":
      return seg.keys.flatMap((k) => {
        if (Array.isArray(v) && typeof k === "number") {
          const i = k < 0 ? v.length + k : k;
          return i in v ? [{ path: [...path, i], value: v[i] }] : [];
        }
        if (isObj(v) && Object.hasOwn(v, String(k))) return [{ path: [...path, String(k)], value: v[String(k)] }];
        return [];
      });
    case "wild":
      return children(v).map(([k, x]) => ({ path: [...path, k], value: x }));
    case "slice": {
      if (!Array.isArray(v)) return [];
      const n = v.length;
      const st = seg.step;
      if (!st) return [];
      const at = (x: number) => (x < 0 ? n + x : x);
      const from = st > 0 ? Math.max(0, at(seg.a ?? 0)) : Math.min(n - 1, at(seg.a ?? n - 1));
      const to = st > 0 ? Math.min(n, at(seg.b ?? n)) : seg.b === undefined ? -1 : Math.max(-1, at(seg.b));
      const out: Match[] = [];
      for (let i = from; st > 0 ? i < to : i > to; i += st) out.push({ path: [...path, i], value: v[i] });
      return out;
    }
    case "filter":
      return children(v).filter(([, x]) => seg.f(x, root)).map(([k, x]) => ({ path: [...path, k], value: x }));
    case "deep": {
      const out: Match[] = [];
      const visit = (x: Match) => {
        for (const y of apply(seg.seg, x, root)) out.push(y);
        children(x.value).forEach(([k, y]) => visit({ path: [...x.path, k], value: y }));
      };
      visit(m);
      return out;
    }
  }
}

function walk(from: unknown, segs: Seg[], root: unknown): Match[] {
  let cur: Match[] = [{ path: [], value: from }];
  for (const seg of segs) cur = cur.flatMap((m) => apply(seg, m, root));
  return cur;
}
export const run = (root: unknown, q: string): Match[] => walk(root, tokenize(q), root);

export const matchPath = (m: Match) => pathOf(m.path);
