/**
 * What stands in a Word file, as a list of things with properties: every formula, picture, table, heading,
 * paragraph … Freely written rules are checked against this list, so it only says what the file really
 * shows. A property that cannot be told is missing, and nothing is concluded from it.
 */
import { bare } from "./why";
import { sentences, WORD } from "../text";
import { xml, type Docx, type P } from "./docx";
import { isReferences } from "./rules";
import { isList, numeralFacts, roles, type Fact, type FactKind, type Value } from "./things";

export type { Fact } from "./things";
const { kid, kids, val, on, all } = xml;
const M = "http://schemas.openxmlformats.org/officeDocument/2006/math";
const maths = (el: Element | Document, name: string) => [...el.getElementsByTagNameNS(M, name)];
const mval = (el: Element | undefined) => el?.getAttributeNS(M, "val") ?? null;
const clean = (s: string) => s.replace(/\ufffc/g, " ").replace(/\s+/g, " ").trim();
const words = (s: string) => (s.match(WORD) ?? []).length;
const uniq = <T,>(a: T[]) => [...new Set(a)];
const one = <T extends string | number | boolean>(a: T[]): Value | undefined => (a.length > 1 ? a : a[0]);

const UNIT = "°C|°F|%|‰|mol/L|mol/l|g/mol|kJ/mol|J/mol|g/L|g/l|mg/L|mg/l|m/s|km/h|mL|ml|µL|μL|µl|μl|dL|cL|kg|mg|µg|μg|ng|nm|µm|μm|mm|cm|dm|km|kJ|kPa|hPa|MPa|mbar|bar|mol|mmol|mV|kV|mA|kHz|MHz|GHz|Hz|kW|MW|eV|Pa|rpm|min|ms|h|g|m|s|L|l|K|J|V|A|W|N|M";
const NUMBER = String.raw`(\d+(?:[.,]\d+)?(?:\s?[·×x*]\s?10(?:\^?[-−]?\d+|[⁻⁰¹²³⁴-⁹]+))?)((?:\s?(?:±|\+\/-|\+-)\s?\d+(?:[.,]\d+)?)?)`;
const QUANTITY = new RegExp(String.raw`(?<![\p{L}\d.,_–-])\(?${NUMBER}\)?([\s\u00a0\u202f\u2009]?)(${UNIT})(?![\p{L}\d])`, "gu");

const CAPTION = { figure: /^\s*(?:Abb(?:ildung|\.)|Fig(?:ure|\.)|Bild|Schema|Diagramm)\s*(\d+(?:[.\-–]\d+)*)?/i, table: /^\s*(?:Tab(?:elle|\.)|Table)\s*(\d+(?:[.\-–]\d+)*)?/i };
const WORDS = { figure: "Abb(?:ildung(?:en)?|\\.)?|Fig(?:ures?|s?\\.)?|Bild(?:er)?|Schema(?:ta)?|Diagramme?", table: "Tab(?:elle[n]?|\\.)?|Tables?", formula: "Gleichung(?:en)?|Gl\\.|Gln\\.|Formeln?|Reaktionsgleichung(?:en)?|Eq(?:uations?|s?\\.)" };
/** Numbers that a text points to: "Abb. 3", "Abbildungen 2 und 3", "Gl. (4) bis (6)". */
function pointed(text: string, what: keyof typeof WORDS): Set<string> {
  const out = new Set<string>();
  const no = String.raw`\(?\d+(?:[.\-–]\d+)*[a-z]?\)?`;
  for (const m of text.matchAll(new RegExp(String.raw`(?<!\p{L})(?:${WORDS[what]})[\s\u00a0]*(${no}(?:\s*(?:,|und|and|&|sowie|oder|bis|to|–)\s*${no})*)`, "giu"))) {
    const list = m[1].match(/\d+(?:[.\-–]\d+)*|bis|to|–/g) ?? [];
    list.forEach((x, i) => {
      if (/^\d/.test(x)) return out.add(x);
      const a = Number(list[i - 1]), b = Number(list[i + 1]);
      if (b - a < 50) for (let n = a; n <= b; n++) out.add(String(n));
    });
  }
  return out;
}

/** I and we, but not in what is quoted. */
const PERSON = /(?<!\p{L})(?:ich|mich|mir|mein(?:e[mnrs]?)?|wir|uns|unser(?:e[mnrs]?)?|I|me|my|we|our|us)(?!\p{L})/iu;
const person = (s: string) => PERSON.test(s.replace(/[„“”"«»][^„“”"«»]*[“”"«»]/g, "").replace(/(?<!\p{L})(?:US|I)(?=\.|\s?[=:)]|\d)/gu, ""));
const cites = (x: string) => /\([^()]*\b(?:1[89]|20)\d\d[a-z]?\b[^()]*\)|\[\d+(?:\s*[,–-]\s*\d+)*\]/.test(x);

/** Passages in quotation marks. Single words are often just terms. */
const quotationFacts = (s: string, where: string, noted = false): Fact[] =>
  [...s.matchAll(/(?:„([^“”"]+)[“”"]|“([^”]+)”|»([^«]+)«|(?<!\p{L})"([^"]+)"(?!\p{L}))/gu)].flatMap((m) => {
    const x = m[1] ?? m[2] ?? m[3] ?? m[4], n = words(x);
    return n < 4 ? [] : [{ kind: "quotation" as const, where, label: m[0].slice(0, 120), props: { words: n, has_page: /\bS\.\s?\d|\bpp?\.\s?\d|\d{4}[a-z]?:\s*\d/.test(s.slice(m.index + m[0].length, m.index + m[0].length + 80)) || (noted ? undefined : false), has_citation: noted || cites(s.slice(m.index + m[0].length, m.index + m[0].length + 160).split(/[.!?]\s+\p{Lu}/u)[0]) || cites(s.slice(Math.max(0, m.index - 60), m.index)), text: x } }];
  });
/** "(Müller, 2019, S. 3; Kurz 2020)", "Müller (2019)" and "[3, 5–7]" */
function citationFacts(s: string, where: string): Fact[] {
  const out: Fact[] = [];
  const add = (label: string, props: Fact["props"]) => out.push({ kind: "citation", where, label, props: { ...props, text: label } });
  for (const m of s.matchAll(/\(([^()]*?\b(?:1[5-9]|20)\d\d[a-z]?\b[^()]*)\)|\[(\d+(?:\s*[,–-]\s*\d+)*)([^\]\d][^\]]*)?\]/g)) {
    if (m[2]) add(m[0], { style: "number", has_page: /\bS\.|\bpp?\./.test(m[3] ?? "") });
    else for (const one of m[1].split(";")) {
      const year = /(?<!\d[./-])(?<![\d.])((?:1[5-9]|20)\d\d)[a-z]?(?![\d.]*\d)/.exec(one);
      if (!year) continue;
      const before = one.slice(0, year.index);
      const inside = /\p{Lu}[\p{L}'’-]{2,}/u.test(before) && !/\d/.test(before);
      const beside = !before.trim() && /(\p{Lu}[\p{L}'’-]{2,}(?:\s+et\s+al\.|\s+u\.\s?a\.)?)\s*$/u.exec(s.slice(0, m.index))?.[1];
      if (inside || beside) add(beside ? `${beside} ${m[0]}` : one.trim(), { style: "author_year", has_page: /\bS\.|\bpp?\.|:\s*\d/.test(one.slice(year.index)) });
    }
  }
  return out;
}
/** What only shows when everything is read: is the cited source in the list, are the numbers in a row? */
function together(out: Fact[]) {
  const refs = out.filter((f) => f.kind === "reference"), first = (f: Fact) => /^\[?(\d{1,3})[\].)]\s/.exec(f.label)?.[1];
  if (refs.length) for (const f of out) if (f.kind === "citation") {
    const nos = f.label.match(/\d+/g) ?? [];
    if (f.props.style === "number") f.props.listed = refs.some(first) ? nos.slice(0, 1).every((n) => refs.some((r) => first(r) === n)) : Number(nos[0]) <= refs.length;
    else {
      const name = /\p{Lu}[\p{L}'’-]{2,}/u.exec(f.label.replace(/^(?:Vgl\.|Siehe|See)\s*/i, ""))?.[0] ?? "", year = /(?:1[5-9]|20)\d\d/.exec(f.label)?.[0] ?? "";
      f.props.listed = refs.some((r) => String(r.props.text).includes(name) && String(r.props.text).includes(year));
    }
  }
  const name = (f: Fact) => /\p{Lu}[\p{L}'’-]+/u.exec(String(f.props.text).replace(/^(?:\[?\d+[\].)]\s*)?(?:(?:\p{Lu}\.[\s-]*)+)?(?:(?:von|van|de|der|den)\s+)*/u, ""))?.[0] ?? "";
  refs.forEach((f, i) => { f.props.sorted = !i || name(refs[i - 1]).localeCompare(name(f), "de", { sensitivity: "base" }) <= 0; });
  const heads = out.filter((f) => f.kind === "heading");
  heads.forEach((f, i) => {
    const l = Number(f.props.level);
    if (!(l > 1)) return;
    const beside = (step: 1 | -1) => { for (let k = i + step; heads[k] && Number(heads[k].props.level) >= l; k += step) if (heads[k].props.level === l) return true; return false; };
    f.props.sibling = beside(1) || beside(-1);
  });
  const chapters = out.filter((f) => f.kind === "section" && !isList(f.label));
  chapters.forEach((f, i) => {
    const n = (k: FactKind) => out.filter((x) => x.kind === k && x.where === f.where).length;
    Object.assign(f.props, { position: i + 1, position_from_end: chapters.length - i, comes_after: chapters.slice(0, i).map((x) => x.label).join("\n"), comes_before: chapters.slice(i + 1).map((x) => x.label).join("\n"), count_figure: n("figure"), count_table: n("table"), count_formula: n("formula"), count_citation: n("citation"), count_heading: Math.max(0, n("heading") - 1) });
  });
}
const sentenceFacts = (list: string[], where: string, noted = false): Fact[] =>
  list.map((x) => ({ kind: "sentence", where, label: x, props: { words: words(x), chars: x.length, has_citation: noted || cites(x), has_number: /\d/.test(x), first_person: person(x), letters: x, text: x } }));
/** `at`: where the number starts, `gap`: the place between number and unit. */
export const quantities = (s: string, where: string) =>
  [...s.matchAll(QUANTITY)].map((m) => ({ at: m.index + m[0].indexOf(m[1]), number: m[1], gap: { from: m.index + m[0].length - m[4].length - m[3].length, to: m.index + m[0].length - m[4].length }, fact: quantityFact(m, where) }));
const quantityFact = (m: RegExpMatchArray, where: string): Fact => ({ kind: "quantity", where, label: m[0].trim(), props: { unit: m[4], decimals: /[.,](\d+)/.exec(/^[\d.,]+/.exec(m[1])![0])?.[1].length ?? 0, space_before_unit: !!m[3], decimal_sign: /\d([.,])\d/.exec(m[1])?.[1], uncertainty: !!m[2] } });
const quantityFacts = (s: string, where: string) => quantities(s, where).map((x) => x.fact);
/** `before`: the text that would have to cite it. */
function referenceFact(s: string, where: string, before: string): Fact[] {
  if (!/\p{L}{3}/u.test(s) || s.length <= 15) return [];
  const year = [...s.matchAll(/(?<!\d)(1[5-9]\d\d|20\d\d)(?!\d)/g)].map((m) => Number(m[1])).filter((y) => y <= new Date().getFullYear() + 1);
  const bracket = /\((1[5-9]\d\d|20\d\d)[a-z]?\)/.exec(s);
  const no = /^\[?(\d{1,3})[\].)]\s/.exec(s)?.[1];
  const name = /^(?:\[?\d+[\].)]\s*)?(?:(?:[A-ZÄÖÜ]\.\s*)+)?([\p{Lu}][\p{L}'’-]{2,})/u.exec(s)?.[1];
  const y = bracket ? Number(bracket[1]) : uniq(year).length === 1 ? year[0] : undefined;
  const cited = no && /\[\d/.test(before) ? new RegExp(`\\[[^\\]]*(?<!\\d)${no}(?!\\d)[^\\]]*\\]`).test(before) || ranges(before).has(Number(no)) : name ? new RegExp(`${name.replace(/[’']/g, ".")}[^.\\n]{0,40}${y ?? ""}`).test(before) : undefined;
  return [{ kind: "reference", where, label: s.slice(0, 80), props: { cited, year: y, has_doi: /\bdoi\b|10\.\d{4,}\//i.test(s), has_url: /https?:|www\./i.test(s), has_access_date: /(?:zugriff|abgerufen|aufgerufen|zuletzt|besucht|abruf|accessed|retrieved|visited)/i.test(s) && /\d/.test(s), text: s } }];
}
/** Capital letters in a row, without the ones everybody knows and Roman numerals. */
const explains = (full: string, short: string) => {
  const a = short.replace(/[^\p{L}\p{N}]/gu, "\\$&");
  return new RegExp(`\\(${a}s?\\)|${a}s?\\s*\\([^)]*\\p{L}{4}`, "u").test(full);
};
/** "… (Fehler: „HCl“, „Abb.“)": what people name as an example counts as an abbreviation too. */
export function named(rule: string, facts: Fact[]): Fact[] {
  const examples = rule.slice(bare(rule).length).match(/[„“”"»«]([^„“”"»«\s]{2,12})[„“”"»«]/gu)?.map((x) => x.slice(1, -1)) ?? [];
  const full = String(facts.find((f) => f.kind === "document")?.props.text ?? "");
  const more = [...new Set(examples)].filter((x) => /^\p{L}/u.test(x) && !facts.some((f) => f.kind === "abbreviation" && f.label === x) && new RegExp(`(?<![\\p{L}\\p{N}])${x.replace(/[^\p{L}\p{N}]/gu, "\\$&")}(?![\\p{L}\\p{N}])`, "u").test(full));
  return more.length ? [...facts, ...more.map((x): Fact => ({ kind: "abbreviation", where: "", label: x, props: { explained: explains(full, x) } }))] : facts;
}
function abbreviationFacts(full: string, list: string[]): Fact[] {
  const known = /^(?:DIN|ISO|EN|DNA|RNA|USA|EU|UK|PDF|DOI|ISBN|URL|HTML|USB|LED|PC|AG|GMBH|OK|TV|NR|[IVXLCDM]+)$/;
  return uniq([...full.matchAll(/(?<![\p{L}\d-])([A-ZÄÖÜ]{2,6}s?)(?![\p{L}\d])/gu)].map((m) => m[1].replace(/s$/, "")))
    .filter((a) => !known.test(a) && new RegExp(`(?<!\\p{Lu}\\s)${a}(?!\\s\\p{Lu}{2})`, "u").test(full))
    .map((a) => {
      const there = list.some((x) => new RegExp(`(?<!\\p{L})${a}(?!\\p{L})`, "u").test(x));
      return { kind: "abbreviation", where: "", label: a, props: { listed: there, explained: there || explains(full, a) } };
    });
}

const counts = (out: Fact[], kinds: FactKind[]) => Object.fromEntries(kinds.map((k) => [`count_${k}`, out.filter((f) => f.kind === k && !(k === "section" && isList(f.label))).length]));
/** The same list for a text without a file: how things look is unknown, what is written is not. */
export function textFacts(text: string): Fact[] {
  const out: Fact[] = [], chapters: { title: string; numbered: boolean; ps: string[] }[] = [];
  const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
  const heading = (l: string) => /^#{1,6}\s/.test(l) || (l.length < 80 && !/[.!?:;,]$/.test(l) && (/^\d+(?:\.\d+)*\.?\s+\p{Lu}/u.test(l) || (words(l) < 5 && roles(l).length > 0)));
  const level = (l: string) => /^#+/.exec(l)?.[0].length ?? /^\d+(?:\.\d+)*/.exec(l)?.[0].split(".").length ?? 1;
  const top = Math.min(9, ...lines.filter(heading).map(level));
  let refs = false;
  const body = lines.filter((l) => {
    if (heading(l) && level(l) === top) refs = isReferences(l.replace(/^#+\s*/, ""));
    return !refs;
  }).join("\n");
  let chapter = "";
  for (const l of lines) {
    if (heading(l)) {
      const s = l.replace(/^#+\s*/, ""), numbered = /^\d/.test(s);
      if (level(l) === top) chapters.push({ title: (chapter = s), numbered, ps: [] });
      out.push({ kind: "heading", where: chapter, label: s, props: { level: level(l), numbered, letters: s, text: s, words: words(s), chars: s.length } });
      continue;
    }
    if (isReferences(chapter)) {
      out.push(...referenceFact(l, chapter, body));
      continue;
    }
    const ss = sentences(l);
    chapters.at(-1)?.ps.push(l);
    out.push({ kind: "paragraph", where: chapter, label: l, props: { words: words(l), sentences: ss.length, chars: l.length, has_citation: cites(l), letters: l, text: l } }, ...sentenceFacts(ss, chapter), ...quantityFacts(l, chapter), ...numeralFacts(l, chapter), ...quotationFacts(l, chapter), ...citationFacts(l, chapter));
  }
  out.push(...abbreviationFacts(body, []).map((f) => ({ ...f, props: { ...f.props, listed: undefined } })));
  for (const c of chapters) out.push({ kind: "section", where: c.title, label: c.title, props: { title: c.title, numbered: c.numbered, words: c.ps.length ? words(c.ps.join("\n")) : undefined, paragraphs: c.ps.length || undefined, chars: c.ps.join(" ").length, text: c.ps.join("\n") } });
  together(out);
  // Pictures and formulas do not show in plain text.
  for (const f of out) if (f.kind === "section") Object.assign(f.props, { count_figure: undefined, count_table: undefined, count_formula: undefined });
  if (lines.length) out.push({ kind: "document", where: "", label: "", props: { words: words(body), chars: body.length, ...counts(out, ["heading", "section", "citation", "quotation", "abbreviation"]), count_reference: out.filter((f) => f.kind === "reference").length || undefined, text: body } });
  return out;
}

type Block = { p: P; el: Element; text: string };

export function facts(d: Docx): Fact[] {
  const out: Fact[] = [];
  const ps = d.paras.filter((p) => !p.other && p.part === d.main);
  const body = ps[0] && kid(d.part(d.main)!.documentElement, "body");
  if (!body) return out;
  const byEl = new Map(ps.map((p) => [p.el, p]));
  const texts = new Map(ps.map((p) => [p, clean(p.info.text)]));
  const t = (p: P) => texts.get(p) ?? "";
  // "Tabelle 1 zeigt …" is a sentence that starts like a caption.
  const kindOf = (p: P) => (p.info.kind === "caption" && /^\S+\s*[\d.\-–]+\s+\p{Ll}/u.test(t(p)) && /[.!?]$/.test(t(p)) && !d.chain(d.styleId(p.el)).some((s) => /caption|beschriftung/i.test(s.name)) ? "body" : p.info.kind);

  // Lists of formulas, figures, tables, abbreviations: made by Word, or typed under a heading of that name.
  const lists = { formula: /formel|gleichung|equation|formula/i, figure: /abbildung|figure|bilder/i, table: /tabelle|table(?!.*contents)/i, abbreviation: /abkürzung|abbreviation|akronym/i };
  const listed: Record<keyof typeof lists, string[] | null> = { formula: null, figure: null, table: null, abbreviation: null };
  const inList = new Set<P>();
  let now: keyof typeof lists | null = null;
  for (const p of ps) {
    const s = t(p);
    const field = all(p.el, "instrText").map((e) => e.textContent ?? "").join("");
    const c = /\bTOC\b.*\\[ca]\s+"?([^"\\]+)/.exec(field)?.[1];
    if (c) now = (Object.keys(lists) as (keyof typeof lists)[]).find((k) => lists[k].test(c)) ?? null;
    else if (/^\s*TOC\b/.test(field)) now = null;
    else if (/(?:verzeichnis|^(?:list|index) of\b.*|^abkürzungen|^abbreviations)$/i.test(s) && s.length < 60) {
      now = (Object.keys(lists) as (keyof typeof lists)[]).find((k) => lists[k].test(s)) ?? null;
      if (now) listed[now] ??= [];
      continue;
    } else if (p.info.kind === "heading" && !p.table) now = null;
    if (now && s) {
      (listed[now] ??= []).push(s);
      inList.add(p);
    }
  }
  const isListed = (k: "formula" | "figure" | "table", number: string, caption: string): boolean | undefined => {
    const l = listed[k];
    if (!l) return false;
    const rest = caption.replace(CAPTION[k === "formula" ? "figure" : k], "").replace(/^[\s:.–-]+/, "").toLowerCase();
    if (rest.length > 5 && l.some((x) => x.toLowerCase().includes(rest.slice(0, 40)))) return true;
    if (!number) return l.some((x) => /\d/.test(x)) || !l.length ? false : undefined;
    // The number of the page stands at the end, it is not the number of the formula.
    const esc = number.replace(/[.\-–]/g, "[.\\-–]");
    if (l.some((x) => new RegExp(`^(?:[^\\d]{0,20})\\(?${esc}\\)?(?![\\d.\\-–]*\\d)`).test(x) || new RegExp(`\\(${esc}\\)`).test(x))) return true;
    return l.some((x) => /^(?:[^\d]{0,20})\(?\d|\(\d/.test(x)) || !l.length ? false : undefined;
  };

  const running = ps.filter((p) => !inList.has(p) && !/^(?:toc|cover|caption|references|code)$/.test(kindOf(p)) && t(p));
  const full = running.map(t).join("\n");
  /** Is the first mention before the thing itself? */
  const before = (k: "figure" | "table" | "formula", number: string, p: P | undefined) => {
    const i = p ? ps.indexOf(p) : -1;
    if (!number || i < 0) return undefined;
    return pointed(running.filter((q) => ps.indexOf(q) < i).map(t).join("\n"), k).has(number.replace(/[a-z]$/, ""));
  };
  const last: Record<string, string> = {};
  /** 1, 2, 3 or 2.1, 2.2, 3.1 */
  const follows = (k: string, number: string) => {
    // What has no number at all is not numbered consecutively either.
    if (!number) return false;
    const now = number.split(/[.\-–]/).map((x) => parseInt(x, 10)), old = last[k]?.split(/[.\-–]/).map((x) => parseInt(x, 10));
    last[k] = number;
    if (!old) return now.at(-1) === 1;
    return now.length === 1 ? now[0] === old[0] + 1 || (now[0] === old[0] && /[a-z]$/.test(number)) : now[0] === old[0] ? now.at(-1) === old.at(-1)! + 1 : now[0] > old[0] && now.at(-1) === 1;
  };
  const seen = { figure: pointed(full, "figure"), table: pointed(full, "table"), formula: pointed(full, "formula") };

  // Everything in the order of the document. Tables stay whole.
  const flat: { el: Element; tbl: boolean }[] = [];
  const walk = (el: Element) => {
    for (const c of kids(el)) {
      if (c.localName === "p") flat.push({ el: c, tbl: false });
      else if (c.localName === "tbl") flat.push({ el: c, tbl: true });
      else if (/^(?:sdt|sdtContent|customXml|ins|moveTo)$/.test(c.localName)) walk(c);
    }
  };
  walk(body);
  const block = (i: number): Block | null => {
    const x = flat[i];
    const p = x && !x.tbl ? byEl.get(x.el) : undefined;
    return p ? { p, el: x.el, text: t(p) } : null;
  };
  const near = (i: number, step: 1 | -1) => {
    for (let k = i + step, n = 0; flat[k] && n < 2; k += step) {
      const b = block(k);
      if (!b) return null;
      if (b.text) return b;
      n++;
    }
    return null;
  };
  const captionOf = (i: number, k: "figure" | "table") => {
    const own = block(i);
    if (own && CAPTION[k].test(own.text)) return { text: own.text, at: "below" };
    const isOne = (b: Block | null) => !!b && b.text.length < 400 && CAPTION[k].test(b.text) && (b.p.info.kind === "caption" || /^\S+\s*[\d.\-–]+\s*[:.–-]/.test(b.text) || b.text.length < 200) && !(kindOf(b.p) === "body" && /[.!?]$/.test(b.text) && /^\S+\s*[\d.\-–]+\s+\p{Ll}/u.test(b.text));
    const [up, down] = [near(i, -1), near(i, 1)];
    // Between two pictures one caption fits both neighbours, so the usual side is asked first.
    const order = k === "figure" ? ([[down, "below"], [up, "above"]] as const) : ([[up, "above"], [down, "below"]] as const);
    for (const [b, at] of order) if (isOne(b) && !taken.has(b!.el)) return { text: b!.text, at, el: b!.el };
    return null;
  };
  const taken = new Set<Element>();
  const alignOf = (p: P, cell?: Element) => {
    // A formula between two tabs sits on the stop it was moved to.
    const m = maths(p.el, "oMath")[0];
    const tabs = all(p.el, "tab").filter((x) => x.parentElement?.localName === "r" && m && x.compareDocumentPosition(m) & Node.DOCUMENT_POSITION_FOLLOWING).length;
    if (tabs) {
      const stops = kids(d.first(p, "tabs") ?? p.el, "tab").filter((x) => val(x) !== "clear").sort((a, b) => Number(val(a, "pos")) - Number(val(b, "pos")));
      const v = val(stops[tabs - 1]);
      return v === "center" || v === "right" ? v : v ? "left" : undefined;
    }
    if (cell) {
      const row = kids(cell.parentElement!, "tc");
      const mid = row.length === 3 && row.indexOf(cell) === 1;
      if (!mid && row.length > 1) return undefined;
    }
    return undefined;
  };
  const mathJc = (() => {
    const s = d.settings;
    return mval(s ? maths(s, "defJc")[0] : undefined) ?? "centerGroup";
  })();
  const mathFont = (() => {
    const s = d.settings;
    return mval(s ? maths(s, "mathFont")[0] : undefined) ?? "Cambria Math";
  })();

  const formula = (p: P, where: string, cell?: Element) => {
    const all1 = maths(p.el, "oMath").filter((m) => !m.parentElement?.closest("oMath"));
    if (!all1.length) return false;
    const inPara = maths(p.el, "oMathPara");
    const rowText = cell ? clean([...cell.parentElement!.children].map((c) => c.textContent ?? "").join(" ")) : "";
    const outside = t(p);
    // Beside a formula of its own there is a number at most. Everything else is a formula within a sentence.
    if (!inPara.length && outside && !/^[\s(\[]*(?:(?:Gl(?:eichung|\.)|Formel|Eq\.?)\s*)?[\d.\-–a-z]{0,8}[\s)\]]*[.,;]?$/i.test(outside)) return false;
    const text = all1.map((m) => maths(m, "t").map((x) => x.textContent).join("")).join(" ");
    const tail = `${outside} ${rowText} ${/#\s*\(?([\d.\-–]+)\)?\s*$/.exec(text)?.[0] ?? ""}`;
    const number = /\((?:Gl\.?\s*|Eq\.?\s*)?([A-Z]?\d+(?:[.\-–]\d+)*[a-z]?)\)\s*[.,;]?\s*$/.exec(tail.trim())?.[1] ?? /#\s*\(?([\d.\-–]+)/.exec(tail)?.[1] ?? /^(?:Gl(?:eichung|\.)|Formel)\s*(\d+(?:[.\-–]\d+)*)/.exec(outside)?.[1] ?? "";
    const runs = all1.flatMap((m) => maths(m, "r"));
    const letters = runs.filter((r) => /\p{L}/u.test(maths(r, "t").map((x) => x.textContent).join("")));
    const look = letters.map((r) => {
      const pr = [...r.children].find((c) => c.namespaceURI === M && c.localName === "rPr");
      const plain = pr && maths(pr, "nor").some((x) => (mval(x) ?? "1") !== "0" && mval(x) !== "off");
      const sty = plain ? "p" : mval(pr ? maths(pr, "sty")[0] : undefined) ?? "i";
      const own = kid(r, "rPr");
      return {
        italic: plain ? on(kid(own, "i")) : /i/.test(sty), bold: plain ? on(kid(own, "b")) : /b/.test(sty),
        font: val(kid(own, "rFonts"), "ascii") ?? mathFont, size: Number(val(kid(own, "sz"))) / 2 || d.size(p),
      };
    });
    const jc = inPara.length ? (mval(maths(inPara[0], "jc")[0]) ?? mathJc) : null;
    const align = inPara.length ? (/center/i.test(jc!) ? "center" : jc) : alignOf(p, cell) ?? (cell && kids(cell.parentElement!, "tc").length > 1 ? undefined : p.info.align === "justify" ? "left" : p.info.align ?? undefined);
    out.push({
      kind: "formula", where, label: text.replace(/#.*$/, "").slice(0, 60),
      props: {
        align: align ?? (cell ? (d.align(p) === "center" ? "center" : undefined) : undefined), italic: one(uniq(look.map((x) => x.italic))), bold: one(uniq(look.map((x) => x.bold))), font: one(uniq(look.map((x) => x.font))), size: one(uniq(look.map((x) => x.size))),
        consecutive: follows("formula", number), mentioned_before: before("formula", number, p),
        numbered: !!number, listed: isListed("formula", number, ""), mentioned: number ? seen.formula.has(number.replace(/[a-z]$/, "")) || new RegExp(`\\(${number.replace(/[.\-–]/g, "[.\\-–]")}\\)`).test(full.replace(outside, "")) : seen.formula.size ? undefined : false,
      },
    });
    return true;
  };

  /** Title of the chapter on the first level that everything belongs to. */
  let chapter = "";
  const top = Math.min(...ps.filter((p) => p.info.kind === "heading" && p.info.level).map((p) => p.info.level!), 9);
  const chapters: { title: string; numbered: boolean; starts: boolean; ps: P[] }[] = [];
  let broke = true;
  const lookOf = (p: P) => {
    const runs = p.runs.filter((r) => clean(r.text)), cm = (n: number) => Math.round((n / 567) * 100) / 100;
    const line = p.info.line && "times" in p.info.line ? Math.round(p.info.line.times * 100) / 100 : undefined;
    return {
      font: one(uniq(p.info.runs.map((r) => r.font))), size: one(uniq(p.info.runs.map((r) => r.size))), italic: one(uniq(runs.map((r) => italic(d, p, r)))), bold: one(uniq(runs.map((r) => d.bold(p, r)))), align: p.info.align ?? undefined,
      color: one(uniq(runs.map((r) => colour(val(d.mark(p, r, "color")))))), underlined: one(uniq(runs.map((r) => { const u = d.mark(p, r, "u"); return !!u && val(u) !== "none"; }))),
      line_spacing: line, space_before: d.number(p, "spacing", "before") / 20, space_after: d.number(p, "spacing", "after") / 20, indent_first: cm(d.number(p, "ind", "firstLine")), indent_hanging: cm(d.number(p, "ind", "hanging")), indent_left: cm(d.number(p, "ind", "left") || d.number(p, "ind", "start")),
    };
  };
  const capsOf = (p: P, s: string) => { const runs = p.runs.filter((r) => clean(r.text)); return runs.length && runs.every((r) => on(d.mark(p, r, "caps"))) ? s.toUpperCase() : s; };
  let headingBefore: Fact | null = null;
  flat.forEach((x, i) => {
    if (x.tbl) {
      const inside = all(x.el, "p").map((el) => byEl.get(el)).filter((p) => p !== undefined);
      if (inside.some((p) => inList.has(p))) return;
      let made = false;
      for (const p of inside) made = formula(p, chapter, p.el.closest("tc") ?? closest(p.el, "tc") ?? undefined) || made;
      const cells = all(x.el, "tc").length;
      if ((made && all(x.el, "tr").length <= 2) || cells < 2 || inside.every((p) => p.info.kind === "cover")) return;
      // Pictures side by side are often held by a table without lines.
      const pics = inside.filter((p) => picture(p.el));
      if (pics.length && pics.length >= inside.filter((p) => t(p) && !CAPTION.figure.test(t(p))).length) return;
      const c = captionOf(i, "table");
      if (c?.el) taken.add(c.el);
      const number = c ? CAPTION.table.exec(c.text)?.[1] ?? "" : "";
      const jc = val(kid(kid(x.el, "tblPr"), "jc")) ?? d.chain(val(kid(kid(x.el, "tblPr"), "tblStyle"))).map((s) => val(kid(kid(s.el, "tblPr"), "jc"))).find(Boolean) ?? "left";
      out.push({ kind: "table", where: chapter, label: c?.text.slice(0, 60) ?? inside.map(t).filter(Boolean).slice(0, 3).join(" | ").slice(0, 60), props: { align: /center/.test(jc) ? "center" : /right|end/.test(jc) ? "right" : "left", caption: c?.text ?? "", caption_position: c?.at ?? "none", consecutive: follows("table", number), mentioned_before: before("table", number, inside[0]), numbered: !!number, listed: isListed("table", number, c?.text ?? ""), mentioned: number ? seen.table.has(number) : c ? undefined : false } });
      broke = false;
      return;
    }
    const p = byEl.get(x.el);
    if (!p) return;
    const s = t(p), kind = kindOf(p);
    const starts = broke || on(d.first(p, "pageBreakBefore")) || /^\f/.test(p.info.text) || firstIsBreak(p.el);
    const ends = !!kid(kid(p.el, "pPr"), "sectPr") && val(kid(kid(kid(p.el, "pPr"), "sectPr"), "type")) !== "continuous";
    if (s || picture(p.el) || maths(p.el, "oMath").length) {
      broke = false;
      if (headingBefore) headingBefore.props.text_follows = kind !== "heading";
      headingBefore = null;
    }
    if (ends || lastIsBreak(p.el)) broke = true;
    if (inList.has(p) || kind === "toc" || kind === "cover" || kind === "code") return;
    const look = lookOf(p);
    if (kind === "heading") {
      const numbered = /^\d+(?:\.\d+)*\.?\s/.test(s) || !!(d.first(p, "numPr") && val(kid(d.first(p, "numPr"), "numId")) !== "0");
      if (p.info.level === top) {
        chapter = s;
        chapters.push({ title: s, numbered, starts, ps: [] });
      }
      const level = p.info.level || undefined;
      out.push({ kind: "heading", where: chapter, label: s, props: { ...look, level, new_page: starts, numbered, letters: capsOf(p, s), text: s, words: words(s), chars: s.length } });
      headingBefore = out.at(-1)!;
      return;
    }
    if (formula(p, chapter)) return;
    if (picture(p.el)) {
      const c = captionOf(i, "figure");
      if (c?.el) taken.add(c.el);
      const number = c ? CAPTION.figure.exec(c.text)?.[1] ?? "" : "";
      out.push({ kind: "figure", where: chapter, label: c?.text.slice(0, 60) ?? "", props: { align: p.info.align === "justify" ? "left" : p.info.align ?? undefined, caption: c?.text ?? "", caption_position: c?.at ?? "none", consecutive: follows("figure", number), mentioned_before: before("figure", number, p), numbered: !!number, listed: isListed("figure", number, c?.text ?? ""), mentioned: number ? seen.figure.has(number) : c ? undefined : false } });
      if (!s || c?.text === s) return;
    }
    if (!s) return;
    if (kind === "caption") {
      if (CAPTION.figure.test(s) || CAPTION.table.test(s)) out.push({ kind: "caption", where: chapter, label: s, props: { ...look, of: CAPTION.figure.test(s) ? "figure" : "table", letters: capsOf(p, s.replace(/^\S+\s*[\d.\-–]*\s*[:.–-]?\s*/, "")), has_citation: cites(s) || /quelle|source|darstellung|nach /i.test(s), text: s, words: words(s), chars: s.length } });
      return;
    }
    if (kind === "references" || isReferences(chapter)) {
      const before = running.filter((q) => !isReferences(q.info.where)).map(t).join("\n");
      out.push(...referenceFact(s, chapter, before).map((f) => ({ ...f, props: { ...look, ...f.props } })));
      return;
    }
    chapters.at(-1)?.ps.push(p);
    const noted = all(p.el, "footnoteReference").length > 0;
    if (kind === "quote") out.push({ kind: "quote", where: chapter, label: s, props: { ...look, words: words(s), has_citation: noted || cites(s), text: s } });
    if (kind !== "body" && kind !== "list") return;
    const ss = sentences(s);
    if (kind === "body") {
      out.push({ kind: "paragraph", where: chapter, label: s, props: { ...look, words: words(s), sentences: ss.length, chars: s.length, has_citation: noted || cites(s), letters: capsOf(p, s), text: s } });
    }
    out.push(...sentenceFacts(ss, chapter, noted), ...quantityFacts(s, chapter), ...numeralFacts(s, chapter), ...quotationFacts(s, chapter, noted), ...citationFacts(s, chapter));
  });

  out.push(...abbreviationFacts(full, listed.abbreviation ?? []));
  for (const c of chapters) {
    const s = c.ps.map(t).join("\n\n");
    // Lists and references have no text of their own to count.
    const bare = !c.ps.length;
    out.push({ kind: "section", where: c.title, label: c.title, props: { title: c.title, numbered: c.numbered, new_page: c.starts, words: bare ? undefined : words(s), paragraphs: bare ? undefined : c.ps.filter((p) => kindOf(p) === "body").length, chars: bare ? undefined : clean(s).length, text: s } });
  }
  for (const p of d.paras) if (!p.other && p.info.kind === "foot" && clean(p.info.text)) out.push({ kind: "footnote", where: "", label: clean(p.info.text), props: { ...lookOf(p), words: words(p.info.text), chars: clean(p.info.text).length, letters: clean(p.info.text), text: clean(p.info.text) } });
  together(out);
  const n = (k: FactKind) => out.filter((f) => f.kind === k).length;
  out.push({ kind: "document", where: "", label: "", props: { words: words(running.filter((p) => /^(?:body|list|quote|heading)$/.test(kindOf(p))).map(t).join("\n")), count_figure: n("figure"), count_table: n("table"), count_formula: n("formula"), count_reference: n("reference"), ...counts(out, ["heading", "section", "citation", "quotation", "abbreviation", "footnote", "caption"]), chars: full.length, ...paper(d), toc: ps.some((p) => p.info.kind === "toc"), text: full } });
  return out;
}

/** Margins and page of the longest part, all in centimetres. */
function paper(d: Docx): Fact["props"] {
  const p = d.pages()[d.mainSection()], m = d.model();
  const cm = (n: number) => Math.round(n * 100) / 100, [a, b] = [p.w, p.h].sort((x, y) => x - y);
  return { margin_top: cm(p.top), margin_bottom: cm(p.bottom), margin_left: cm(p.left), margin_right: cm(p.right), landscape: p.w > p.h, a4: Math.abs(a - 21) < 0.2 && Math.abs(b - 29.7) < 0.2, page_numbers: !!m.numbers?.there, hyphenation: !!m.hyphen, pages: m.count ?? undefined };
}
/** The name people would give a colour. */
function colour(v: string | null): string {
  if (!v || !/^[\da-f]{6}$/i.test(v)) return "black";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16)), hi = Math.max(r, g, b), lo = Math.min(r, g, b);
  if (hi < 48) return "black";
  if (hi - lo < 24) return "gray";
  return b === hi ? "blue" : g === hi ? "green" : g > 0.45 * r ? "other" : "red";
}
const italic = (d: Docx, p: P, r: { el: Element }) => {
  const own = kid(r.el, "rPr");
  const l = [own, ...d.chain(val(kid(own, "rStyle"))).map((s) => kid(s.el, "rPr")), ...d.chain(d.styleId(p.el)).map((s) => kid(s.el, "rPr"))].find((x) => kid(x, "i"));
  return l ? on(kid(l, "i")) : false;
};
const closest = (el: Element, name: string) => {
  let x: Element | null = el;
  while (x && x.localName !== name) x = x.parentElement;
  return x;
};
/** A picture or chart worth a caption: not a logo or a line of a few millimetres. */
function picture(p: Element): boolean {
  return [...all(p, "drawing"), ...all(p, "pict"), ...all(p, "object")].some((d) => {
    const inner = [...d.getElementsByTagName("*")];
    if (!inner.some((e) => /^(?:blip|chart|imagedata|relIds)$/.test(e.localName))) return false;
    if (inner.some((e) => /Equation/i.test(e.getAttribute("ProgID") ?? ""))) return false;
    const size = inner.find((e) => e.localName === "extent");
    return !size || (Number(size.getAttribute("cx")) > 720000 && Number(size.getAttribute("cy")) > 540000);
  });
}
const content = (p: Element) => all(p, "r").flatMap((r) => kids(r).filter((c) => /^(?:t|br|drawing|pict|object|tab)$/.test(c.localName) && (c.localName !== "t" || (c.textContent ?? "").trim())));
const pageBreak = (e: Element | undefined) => e?.localName === "br" && val(e, "type") === "page";
const firstIsBreak = (p: Element) => pageBreak(content(p)[0]);
const lastIsBreak = (p: Element) => pageBreak(content(p).at(-1));
/** [2–5] cites 3 and 4 too. */
function ranges(s: string): Set<number> {
  const out = new Set<number>();
  for (const m of s.matchAll(/\[[^\]]*?(\d+)\s*[–-]\s*(\d+)[^\]]*\]/g)) if (Number(m[2]) - Number(m[1]) < 60) for (let i = Number(m[1]); i <= Number(m[2]); i++) out.add(i);
  return out;
}
