/**
 * State that comes from outside (share links, backups, older versions of an app) is not trusted.
 * conform() keeps only values that have the same shape as the app's own initial state, so a broken
 * or hostile link can never crash an app or smuggle in a value of the wrong type.
 */
const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype;

export function conform<T>(base: T, x: unknown): T {
  if (base === null || base === undefined) return (x === undefined ? base : x) as T;
  if (Array.isArray(base)) {
    if (!Array.isArray(x)) return base;
    // The first element of the initial list describes what an element looks like.
    return (base.length ? x.filter((e) => sameKind(base[0], e)).map((e) => conform(base[0], e)) : x) as T;
  }
  if (isPlain(base)) {
    if (!isPlain(x)) return base;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x)) if (!Object.hasOwn(base, k) && k !== "__proto__") out[k] = v;
    for (const [k, v] of Object.entries(base)) out[k] = Object.hasOwn(x, k) ? conform(v, x[k]) : v;
    return out as T;
  }
  return sameKind(base, x) ? (x as T) : base;
}

function sameKind(a: unknown, b: unknown) {
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b);
  if (typeof a === "number") return typeof b === "number" && Number.isFinite(b);
  if (isPlain(a)) return isPlain(b);
  return typeof a === typeof b && b !== null;
}

/** x if it is one of the allowed values, otherwise the fallback. For modes, formats and other fixed choices. */
export const oneOf = <T extends string>(x: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(x as T) ? (x as T) : fallback);

/** Pairs and quadruples of numbers: only the same length makes sense. */
export const tuple = <T extends number[]>(x: T, or: T): T => (x.length === or.length ? x : or);

export const HEX = /^#[0-9a-f]{6}$/i;
