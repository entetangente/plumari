import { isObj, pathOf } from "./core";

/** Equal as JSON values: the order of keys does not matter. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (isObj(a) && isObj(b)) {
    const k = Object.keys(a);
    return k.length === Object.keys(b).length && k.every((x) => Object.hasOwn(b, x) && same(a[x], b[x]));
  }
  return false;
}

/** Semantic diff: key order and formatting do not matter, only values. */
export type Change = { path: string; t: "add" | "del" | "mod"; a?: unknown; b?: unknown };

export function diff(a: unknown, b: unknown, path: (string | number)[] = [], out: Change[] = []) {
  if (isObj(a) && isObj(b)) {
    for (const k of Object.keys(a)) {
      if (!Object.hasOwn(b, k)) out.push({ path: pathOf([...path, k]), t: "del", a: a[k] });
      else diff(a[k], b[k], [...path, k], out);
    }
    for (const k of Object.keys(b)) if (!Object.hasOwn(a, k)) out.push({ path: pathOf([...path, k]), t: "add", b: b[k] });
  } else if (Array.isArray(a) && Array.isArray(b)) {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      if (i >= b.length) out.push({ path: pathOf([...path, i]), t: "del", a: a[i] });
      else if (i >= a.length) out.push({ path: pathOf([...path, i]), t: "add", b: b[i] });
      else diff(a[i], b[i], [...path, i], out);
    }
  } else if (!same(a, b)) out.push({ path: pathOf(path), t: "mod", a, b });
  return out;
}
