/**
 * Text operations for the text workshop. Each step takes the whole text and returns the new text;
 * steps run in order, so they form a small recipe that can be saved, shared and reused.
 */
export type Params = Record<string, string | boolean>;
export type OpId =
  | "case" | "trim" | "spaces" | "emptyLines" | "dedupe" | "sort" | "reverse" | "shuffle" | "number"
  | "wrapEach" | "replace" | "join" | "split" | "slug" | "accents" | "quotes" | "html" | "extract" | "wrap";
export type Step = { id: string; op: OpId; on: boolean; p: Params };

const words = (s: string) => s.replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2").split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
export const CASES = ["upper", "lower", "title", "sentence", "camel", "pascal", "snake", "kebab", "const"] as const;
export type CaseId = (typeof CASES)[number];
const caseFn: Record<CaseId, (s: string) => string> = {
  upper: (s) => s.toUpperCase(),
  lower: (s) => s.toLowerCase(),
  title: (s) => s.toLowerCase().replace(/(^|[\s\-–(])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()),
  sentence: (s) => s.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()),
  camel: (s) => words(s).map((w, i) => (i ? cap(w) : w.toLowerCase())).join(""),
  pascal: (s) => words(s).map(cap).join(""),
  snake: (s) => words(s).map((w) => w.toLowerCase()).join("_"),
  kebab: (s) => words(s).map((w) => w.toLowerCase()).join("-"),
  const: (s) => words(s).map((w) => w.toUpperCase()).join("_"),
};
const perLine = (t: string, f: (l: string, i: number) => string) => t.split("\n").map(f).join("\n");
const unesc = (s: string) => s.replace(/\\n/g, "\n").replace(/\\t/g, "\t");
const str = (p: Params, k: string, fb = "") => (typeof p[k] === "string" ? (p[k] as string) : fb);
const bool = (p: Params, k: string) => p[k] === true;

const UML: Record<string, string> = { ä: "ae", ö: "oe", ü: "ue", Ä: "Ae", Ö: "Oe", Ü: "Ue", ß: "ss" };
const umlauts = (s: string) => s.normalize("NFC").replace(/[äöüÄÖÜß]/g, (c) => UML[c]);

/** Deterministic shuffle, so the same seed gives the same order (undo and share stay stable). */
function shuffle<T>(arr: T[], seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    const j = Math.abs(h) % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const DEFAULTS: Record<OpId, Params> = {
  case: { to: "title", lines: true },
  trim: {},
  spaces: {},
  emptyLines: {},
  dedupe: { ignoreCase: false },
  sort: { dir: "asc", numeric: true },
  reverse: {},
  shuffle: { seed: "plumari" },
  number: { start: "1", sep: ". " },
  wrapEach: { before: "- ", after: "" },
  replace: { find: "", with: "", regex: false, ignoreCase: false },
  join: { sep: ", " },
  split: { sep: "," },
  slug: {},
  accents: {},
  quotes: { to: "straight" },
  html: {},
  extract: { what: "emails" },
  wrap: { width: "72" },
};

export function apply(text: string, s: Step, lang: string): string {
  const p = s.p;
  switch (s.op) {
    case "case": {
      const f = caseFn[(CASES as readonly string[]).includes(str(p, "to")) ? (str(p, "to") as CaseId) : "title"];
      return bool(p, "lines") ? perLine(text, (l) => f(l)) : f(text);
    }
    case "trim": return perLine(text, (l) => l.trim()).trim();
    case "spaces": return perLine(text, (l) => l.replace(/[ \t\u00a0]+/g, " "));
    case "emptyLines": return text.split("\n").filter((l) => l.trim()).join("\n");
    case "dedupe": {
      const seen = new Set<string>();
      return text.split("\n").filter((l) => {
        const k = bool(p, "ignoreCase") ? l.trim().toLowerCase() : l.trim();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      }).join("\n");
    }
    case "sort": {
      const coll = new Intl.Collator(lang, { numeric: bool(p, "numeric"), sensitivity: "base" });
      const out = text.split("\n").sort(coll.compare);
      return (str(p, "dir") === "desc" ? out.reverse() : out).join("\n");
    }
    case "reverse": return text.split("\n").reverse().join("\n");
    case "shuffle": return shuffle(text.split("\n"), str(p, "seed", "plumari")).join("\n");
    case "number": {
      const n0 = parseInt(str(p, "start", "1"), 10) || 0;
      return perLine(text, (l, i) => `${n0 + i}${unesc(str(p, "sep", ". "))}${l}`);
    }
    case "wrapEach": return perLine(text, (l) => `${unesc(str(p, "before"))}${l}${unesc(str(p, "after"))}`);
    case "replace": {
      const f = str(p, "find");
      if (!f) return text;
      try {
        const rx = new RegExp(bool(p, "regex") ? f : f.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), bool(p, "ignoreCase") ? "gi" : "g");
        const to = unesc(str(p, "with"));
        // Without regular expressions "$1" is just text.
        return bool(p, "regex") ? text.replace(rx, to) : text.replace(rx, () => to);
      } catch {
        return text;
      }
    }
    case "join": return text.split("\n").filter((l) => l.trim()).join(unesc(str(p, "sep", ", ")));
    case "split": {
      const sep = unesc(str(p, "sep", ","));
      return sep ? text.split(sep).map((x) => x.trim()).join("\n") : text;
    }
    case "slug": return perLine(text, (l) => (lang === "de" ? umlauts(l) : l).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
    case "accents": return umlauts(text).normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC");
    case "quotes":
      return str(p, "to") === "german"
        ? text.replace(/"([^"\n]*)"/g, "„$1“").replace(/'([^'\n]*)'/g, "‚$1‘")
        : str(p, "to") === "english"
          ? text.replace(/"([^"\n]*)"/g, "“$1”").replace(/'([^'\n]*)'/g, "‘$1’")
          : text.replace(/[„“”«»]/g, '"').replace(/[‚‘’‹›]/g, "'");
    case "html": {
      const d = new DOMParser().parseFromString(text, "text/html");
      d.querySelectorAll("br").forEach((b) => b.replaceWith("\n"));
      d.querySelectorAll("p,div,li,h1,h2,h3,h4,tr").forEach((b) => b.append("\n"));
      return (d.body.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
    }
    case "extract": {
      const rx: Record<string, RegExp> = {
        emails: /[\w.+-]+@[\w-]+(\.[\w-]+)+/g,
        urls: /https?:\/\/[^\s<>"')]+/g,
        numbers: /(?<![\p{L}\d])-?\d+(?:[.,]\d+)*/gu,
        hashtags: /#[\p{L}\p{N}_]+/gu,
      };
      const found = text.match(rx[str(p, "what", "emails")] ?? rx.emails) ?? [];
      return [...new Set(found)].join("\n");
    }
    case "wrap": {
      const w = Math.max(10, parseInt(str(p, "width", "72"), 10) || 72);
      return perLine(text, (l) => {
        const out: string[] = [];
        let cur = "";
        for (const word of l.split(" ")) {
          if (cur && (cur + " " + word).length > w) {
            out.push(cur);
            cur = word;
          } else cur = cur ? `${cur} ${word}` : word;
        }
        out.push(cur);
        return out.join("\n");
      });
    }
  }
}

export const run = (text: string, steps: Step[], lang: string) => steps.filter((s) => s.on).reduce((t, s) => apply(t, s, lang), text);

/** Checks steps from links and storage: known operations, plain values only. */
export function cleanSteps(x: unknown): Step[] {
  if (!Array.isArray(x)) return [];
  return x
    .filter((s) => s && typeof s === "object" && typeof (s as Step).op === "string" && Object.hasOwn(DEFAULTS, (s as Step).op))
    .slice(0, 30)
    .map((s, i) => {
      const o = s as Step;
      const p: Params = {};
      for (const [k, v] of Object.entries(o.p ?? {})) if (Object.hasOwn(DEFAULTS[o.op], k) && (typeof v === "string" || typeof v === "boolean")) p[k] = typeof v === "string" ? v.slice(0, 500) : v;
      return { id: typeof o.id === "string" ? o.id.slice(0, 20) : `s${i}`, op: o.op, on: o.on !== false, p: { ...DEFAULTS[o.op], ...p } };
    });
}
