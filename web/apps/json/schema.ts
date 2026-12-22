import { isObj, kind, pathOf } from "./core";
import { same } from "./diff";

/**
 * JSON Schema validation: every assertion keyword of draft 2020-12 except unevaluated*, plus the
 * older array form of items. $ref works inside the document (#/$defs/… and #anchor). Keywords that
 * are not checked are listed by unsupported(), so "valid" never hides something.
 */
export type Issue = { path: string; msg: string };
type L = "en" | "de";
const M = {
  en: {
    type: (w: string, g: string) => `Expected ${w}, got ${g}`,
    enum: "Value is not one of the allowed values",
    const: "Value does not match the fixed value",
    req: (k: string) => `Missing required property “${k}”`,
    extra: (k: string) => `Property “${k}” is not allowed`,
    min: (n: number) => `Must be at least ${n}`,
    max: (n: number) => `Must be at most ${n}`,
    above: (n: number) => `Must be greater than ${n}`,
    below: (n: number) => `Must be less than ${n}`,
    multiple: (n: number) => `Must be a multiple of ${n}`,
    minProps: (n: number) => `Needs at least ${n} properties`,
    maxProps: (n: number) => `Allows at most ${n} properties`,
    needs: (a: string, b: string) => `“${a}” also needs “${b}”`,
    name: (k: string) => `Property name “${k}” is not allowed`,
    contains: "No item matches what the list must contain",
    containsMin: (n: number, g: number) => `At least ${n} items must match, found ${g}`,
    containsMax: (n: number, g: number) => `At most ${n} items may match, found ${g}`,
    never: "Nothing is allowed here",
    badPattern: (p: string) => `The pattern ${p} in the schema is not a valid regular expression`,
    minLen: (n: number) => `Must have at least ${n} characters`,
    maxLen: (n: number) => `Must have at most ${n} characters`,
    minItems: (n: number) => `Needs at least ${n} items`,
    maxItems: (n: number) => `Allows at most ${n} items`,
    unique: "Items must be unique",
    pattern: (p: string) => `Does not match pattern ${p}`,
    format: (f: string) => `Not a valid ${f}`,
    anyOf: "Matches none of the allowed variants",
    oneOf: (n: number) => `Must match exactly one variant, matches ${n}`,
    not: "Matches a schema it must not match",
    ref: (r: string) => `Cannot resolve ${r}`,
  },
  de: {
    type: (w: string, g: string) => `Erwartet ${w}, gefunden ${g}`,
    enum: "Wert ist keiner der erlaubten Werte",
    const: "Wert entspricht nicht dem festen Wert",
    req: (k: string) => `Pflichtfeld „${k}“ fehlt`,
    extra: (k: string) => `Feld „${k}“ ist nicht erlaubt`,
    min: (n: number) => `Muss mindestens ${n} sein`,
    max: (n: number) => `Darf höchstens ${n} sein`,
    above: (n: number) => `Muss größer als ${n} sein`,
    below: (n: number) => `Muss kleiner als ${n} sein`,
    multiple: (n: number) => `Muss ein Vielfaches von ${n} sein`,
    minProps: (n: number) => `Braucht mindestens ${n} Felder`,
    maxProps: (n: number) => `Erlaubt höchstens ${n} Felder`,
    needs: (a: string, b: string) => `„${a}“ braucht auch „${b}“`,
    name: (k: string) => `Feldname „${k}“ ist nicht erlaubt`,
    contains: "Kein Eintrag entspricht dem, was die Liste enthalten muss",
    containsMin: (n: number, g: number) => `Mindestens ${n} Einträge müssen passen, gefunden ${g}`,
    containsMax: (n: number, g: number) => `Höchstens ${n} Einträge dürfen passen, gefunden ${g}`,
    never: "Hier ist nichts erlaubt",
    badPattern: (p: string) => `Das Muster ${p} im Schema ist kein gültiger regulärer Ausdruck`,
    minLen: (n: number) => `Braucht mindestens ${n} Zeichen`,
    maxLen: (n: number) => `Darf höchstens ${n} Zeichen haben`,
    minItems: (n: number) => `Braucht mindestens ${n} Einträge`,
    maxItems: (n: number) => `Erlaubt höchstens ${n} Einträge`,
    unique: "Einträge müssen eindeutig sein",
    pattern: (p: string) => `Passt nicht zum Muster ${p}`,
    format: (f: string) => `Kein gültiges Format ${f}`,
    anyOf: "Passt zu keiner der erlaubten Varianten",
    oneOf: (n: number) => `Muss genau einer Variante entsprechen, passt zu ${n}`,
    not: "Entspricht einem Schema, das ausgeschlossen ist",
    ref: (r: string) => `${r} lässt sich nicht auflösen`,
  },
};

const realDate = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(2000, 0, 1));
  d.setUTCFullYear(+m[1], +m[2] - 1, +m[3]);
  return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
};
const realTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d:([0-5]\d|60)(\.\d+)?(z|[+-]([01]\d|2[0-3]):[0-5]\d)$/i.test(s);
const FORMATS: Record<string, (s: string) => boolean> = {
  email: (s) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(s),
  date: realDate,
  time: realTime,
  "date-time": (s) => /^.{10}[t ]/i.test(s) && realDate(s.slice(0, 10)) && realTime(s.slice(11)),
  uri: (s) => /^[a-z][a-z0-9+.-]*:[^\s<>"{}|\\^`]+$/i.test(s),
  uuid: (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s),
  ipv4: (s) => /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(?!$)|$)){4}$/.test(s),
  hostname: (s) => s.length < 254 && /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(s),
};

const typeOf = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? "integer" : kind(v));

const CHECKED = new Set(
  "type enum const minimum maximum exclusiveMinimum exclusiveMaximum multipleOf minLength maxLength pattern format minItems maxItems uniqueItems prefixItems items additionalItems contains minContains maxContains required properties patternProperties additionalProperties propertyNames minProperties maxProperties dependentRequired dependentSchemas dependencies if then else allOf anyOf oneOf not $ref $defs definitions $anchor $schema $id $comment title description default examples deprecated readOnly writeOnly".split(" "),
);
const MAPS = ["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"];
const DATA = ["enum", "const", "default", "examples", "required", "dependentRequired", "type"];

/** Keywords in the schema that validate() does not look at. */
export function unsupported(schema: unknown): string[] {
  const out = new Set<string>();
  const visit = (s: unknown) => {
    if (Array.isArray(s)) return s.forEach(visit);
    if (!isObj(s)) return;
    for (const [k, v] of Object.entries(s)) {
      if (!CHECKED.has(k)) out.add(k);
      else if (k === "format" && typeof v === "string" && !FORMATS[v]) out.add(`format: ${v}`);
      else if (MAPS.includes(k)) Object.values(isObj(v) ? v : {}).forEach(visit);
      else if (!DATA.includes(k)) visit(v);
    }
  };
  visit(schema);
  return [...out];
}

export function validate(data: unknown, schema: unknown, lang: L): Issue[] {
  const m = M[lang];
  const out: Issue[] = [];
  const anchors = new Map<string, unknown>();
  const find = (s: unknown) => {
    if (Array.isArray(s)) return s.forEach(find);
    if (!isObj(s)) return;
    if (typeof s.$anchor === "string") anchors.set(s.$anchor, s);
    Object.values(s).forEach(find);
  };
  find(schema);
  const resolve = (ref: string): unknown => {
    if (!ref.startsWith("#")) return undefined;
    let r: string;
    try {
      r = decodeURIComponent(ref.slice(1));
    } catch {
      return undefined;
    }
    if (r && !r.startsWith("/")) return anchors.get(r);
    return r
      .split("/")
      .slice(1)
      .map((k) => k.replace(/~1/g, "/").replace(/~0/g, "~"))
      .reduce<unknown>((o, k) => ((isObj(o) || Array.isArray(o)) && Object.hasOwn(o, k) ? (o as Record<string, unknown>)[k] : undefined), schema);
  };
  const re = (p: string) => {
    // Many schemas escape more than unicode mode allows, for example "\\-".
    for (const f of ["u", ""]) {
      try {
        return new RegExp(p, f);
      } catch {}
    }
    return null;
  };
  // Values and schemas being compared right now: a $ref that leads back to itself stops here.
  const active: [unknown, unknown, string][] = [];
  const check = (v: unknown, s: unknown, path: (string | number)[], into: Issue[]) => {
    if (s === true || s === undefined) return;
    const at = pathOf(path);
    const say = (msg: string) => void into.push({ path: at, msg });
    if (s === false) return say(m.never);
    if (!isObj(s)) return;
    const n = (k: string) => (typeof s[k] === "number" ? (s[k] as number) : undefined);
    const passes = (x: unknown, sub: unknown, p = path) => {
      const r: Issue[] = [];
      check(x, sub, p, r);
      return !r.length;
    };
    if (typeof s.$ref === "string") {
      const r = resolve(s.$ref);
      if (r === undefined) say(m.ref(s.$ref));
      else if (!active.some((a) => a[0] === v && a[1] === r && a[2] === at)) {
        active.push([v, r, at]);
        check(v, r, path, into);
        active.pop();
      }
    }
    if (s.type !== undefined) {
      const want = Array.isArray(s.type) ? (s.type as string[]) : [s.type as string];
      const got = typeOf(v);
      if (!want.some((w) => w === got || (w === "number" && got === "integer"))) return say(m.type(want.join(" | "), got));
    }
    if (Array.isArray(s.enum) && !s.enum.some((e) => same(e, v))) say(m.enum);
    if (Object.hasOwn(s, "const") && !same(s.const, v)) say(m.const);
    if (typeof v === "number") {
      if (v < n("minimum")!) say(m.min(n("minimum")!));
      if (v > n("maximum")!) say(m.max(n("maximum")!));
      if (v <= n("exclusiveMinimum")!) say(m.above(n("exclusiveMinimum")!));
      if (v >= n("exclusiveMaximum")!) say(m.below(n("exclusiveMaximum")!));
      const mul = n("multipleOf");
      if (mul && mul > 0) {
        const q = v / mul;
        if (Math.abs(q - Math.round(q)) > 1e-9 * Math.max(1, Math.abs(q))) say(m.multiple(mul));
      }
    }
    if (typeof v === "string") {
      const len = [...v].length;
      if (len < n("minLength")!) say(m.minLen(n("minLength")!));
      if (len > n("maxLength")!) say(m.maxLen(n("maxLength")!));
      if (typeof s.pattern === "string") {
        const r = re(s.pattern);
        if (!r) say(m.badPattern(s.pattern));
        else if (!r.test(v)) say(m.pattern(s.pattern));
      }
      if (typeof s.format === "string" && Object.hasOwn(FORMATS, s.format) && !FORMATS[s.format](v)) say(m.format(s.format));
    }
    if (Array.isArray(v)) {
      if (v.length < n("minItems")!) say(m.minItems(n("minItems")!));
      if (v.length > n("maxItems")!) say(m.maxItems(n("maxItems")!));
      if (s.uniqueItems === true && v.some((x, i) => v.slice(0, i).some((y) => same(x, y)))) say(m.unique);
      const pre = Array.isArray(s.prefixItems) ? s.prefixItems : Array.isArray(s.items) ? s.items : [];
      const rest = Array.isArray(s.items) ? s.additionalItems : s.items;
      v.forEach((x, i) => check(x, i < pre.length ? pre[i] : rest, [...path, i], into));
      if (s.contains !== undefined) {
        const hits = v.filter((x, i) => passes(x, s.contains, [...path, i])).length;
        const lo = n("minContains") ?? 1;
        if (hits < lo) say(lo === 1 ? m.contains : m.containsMin(lo, hits));
        if (hits > n("maxContains")!) say(m.containsMax(n("maxContains")!, hits));
      }
    }
    if (isObj(v)) {
      const keys = Object.keys(v);
      const has = (k: string) => Object.hasOwn(v, k);
      if (Array.isArray(s.required)) for (const k of s.required as string[]) if (!has(k)) say(m.req(k));
      if (keys.length < n("minProperties")!) say(m.minProps(n("minProperties")!));
      if (keys.length > n("maxProperties")!) say(m.maxProps(n("maxProperties")!));
      const props = isObj(s.properties) ? s.properties : {};
      const pats = isObj(s.patternProperties) ? Object.entries(s.patternProperties).map(([p, x]) => ({ p, r: re(p), x })) : [];
      for (const { p, r } of pats) if (!r) say(m.badPattern(p));
      for (const k of keys) {
        const p = [...path, k];
        let known = false;
        if (Object.hasOwn(props, k)) {
          known = true;
          check(v[k], props[k], p, into);
        }
        for (const { r, x } of pats)
          if (r?.test(k)) {
            known = true;
            check(v[k], x, p, into);
          }
        if (!known && s.additionalProperties === false) say(m.extra(k));
        else if (!known) check(v[k], s.additionalProperties, p, into);
        if (s.propertyNames !== undefined && !passes(k, s.propertyNames)) say(m.name(k));
      }
      for (const kw of ["dependentRequired", "dependentSchemas", "dependencies"]) {
        const d = s[kw];
        if (!isObj(d)) continue;
        for (const [k, x] of Object.entries(d)) {
          if (!has(k)) continue;
          if (Array.isArray(x)) {
            for (const y of x as string[]) if (!has(y)) say(m.needs(k, y));
          } else check(v, x, path, into);
        }
      }
    }
    if (Array.isArray(s.allOf)) s.allOf.forEach((x) => check(v, x, path, into));
    if (Array.isArray(s.anyOf) && !s.anyOf.some((x) => passes(v, x))) say(m.anyOf);
    if (Array.isArray(s.oneOf)) {
      const hits = s.oneOf.filter((x) => passes(v, x)).length;
      if (hits !== 1) say(m.oneOf(hits));
    }
    if (s.not !== undefined && passes(v, s.not)) say(m.not);
    if (s.if !== undefined) check(v, passes(v, s.if) ? s.then : s.else, path, into);
  };
  check(data, schema, [], out);
  return out;
}
