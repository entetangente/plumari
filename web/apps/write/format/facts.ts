/**
 * What stands in a Word file, as a list of things with properties: every formula, picture, table, heading,
 * paragraph … Freely written rules are checked against this list, so it only says what the file really
 * shows. A property that cannot be told is missing, and nothing is concluded from it.
 */
import { sentences, WORD } from "../text";
import { xml, type Docx, type P } from "./docx";
import { isReferences } from "./rules";

export type FactKind = "formula" | "figure" | "table" | "heading" | "paragraph" | "sentence" | "quantity" | "reference" | "abbreviation" | "section" | "document";
/** Several values when a thing is mixed, for example half of a line in italics. */
export type Value = string | number | boolean | (string | number | boolean)[];
export type Fact = { kind: FactKind; /** what people see of it */ label: string; where: string; props: Record<string, Value | undefined> };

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
      out.push({ kind: "table", where: chapter, label: c?.text.slice(0, 60) ?? inside.map(t).filter(Boolean).slice(0, 3).join(" | ").slice(0, 60), props: { align: /center/.test(jc) ? "center" : /right|end/.test(jc) ? "right" : "left", caption: c?.text ?? "", caption_position: c?.at ?? "none", numbered: !!number, listed: isListed("table", number, c?.text ?? ""), mentioned: number ? seen.table.has(number) : c ? undefined : false } });
      broke = false;
      return;
    }
    const p = byEl.get(x.el);
    if (!p) return;
    const s = t(p), kind = kindOf(p);
    const starts = broke || on(d.first(p, "pageBreakBefore")) || /^\f/.test(p.info.text) || firstIsBreak(p.el);
    const ends = !!kid(kid(p.el, "pPr"), "sectPr") && val(kid(kid(kid(p.el, "pPr"), "sectPr"), "type")) !== "continuous";
    if (s || picture(p.el) || maths(p.el, "oMath").length) broke = false;
    if (ends || lastIsBreak(p.el)) broke = true;
    if (inList.has(p) || kind === "toc" || kind === "cover" || kind === "code") return;
    const runs = p.runs.filter((r) => clean(r.text));
    const look = { font: one(uniq(p.info.runs.map((r) => r.font))), size: one(uniq(p.info.runs.map((r) => r.size))), italic: one(uniq(runs.map((r) => italic(d, p, r)))), bold: one(uniq(runs.map((r) => d.bold(p, r)))), align: p.info.align ?? undefined };
    if (kind === "heading") {
      const numbered = /^\d+(?:\.\d+)*\.?\s/.test(s) || !!(d.first(p, "numPr") && val(kid(d.first(p, "numPr"), "numId")) !== "0");
      if (p.info.level === top) {
        chapter = s;
        chapters.push({ title: s, numbered, starts, ps: [] });
      }
      const level = p.info.level || undefined;
      out.push({ kind: "heading", where: chapter, label: s, props: { ...look, level, new_page: starts, numbered, text: s, words: words(s) } });
      return;
    }
    if (formula(p, chapter)) return;
    if (picture(p.el)) {
      const c = captionOf(i, "figure");
      if (c?.el) taken.add(c.el);
      const number = c ? CAPTION.figure.exec(c.text)?.[1] ?? "" : "";
      out.push({ kind: "figure", where: chapter, label: c?.text.slice(0, 60) ?? "", props: { align: p.info.align === "justify" ? "left" : p.info.align ?? undefined, caption: c?.text ?? "", caption_position: c?.at ?? "none", numbered: !!number, listed: isListed("figure", number, c?.text ?? ""), mentioned: number ? seen.figure.has(number) : c ? undefined : false } });
      if (!s || c?.text === s) return;
    }
    if (!s || kind === "caption") return;
    if (kind === "references" || isReferences(chapter)) {
      const year = [...s.matchAll(/(?<!\d)(1[5-9]\d\d|20\d\d)(?!\d)/g)].map((m) => Number(m[1])).filter((y) => y <= new Date().getFullYear() + 1);
      const bracket = /\((1[5-9]\d\d|20\d\d)[a-z]?\)/.exec(s);
      const no = /^\[?(\d{1,3})[\].)]\s/.exec(s)?.[1];
      const name = /^(?:\[?\d+[\].)]\s*)?(?:(?:[A-ZÄÖÜ]\.\s*)+)?([\p{Lu}][\p{L}'’-]{2,})/u.exec(s)?.[1];
      const y = bracket ? Number(bracket[1]) : uniq(year).length === 1 ? year[0] : undefined;
      const before = running.filter((q) => !isReferences(q.info.where)).map(t).join("\n");
      const cited = no && /\[\d/.test(before) ? new RegExp(`\\[[^\\]]*(?<!\\d)${no}(?!\\d)[^\\]]*\\]`).test(before) || ranges(before).has(Number(no)) : name ? new RegExp(`${name.replace(/[’']/g, ".")}[^.\\n]{0,40}${y ?? ""}`).test(before) : undefined;
      if (/\p{L}{3}/u.test(s) && s.length > 15) out.push({ kind: "reference", where: chapter, label: s.slice(0, 80), props: { cited, year: y, text: s } });
      return;
    }
    chapters.at(-1)?.ps.push(p);
    if (kind !== "body" && kind !== "list") return;
    const ss = sentences(s);
    if (kind === "body") {
      const line = p.info.line && "times" in p.info.line ? Math.round(p.info.line.times * 100) / 100 : undefined;
      out.push({ kind: "paragraph", where: chapter, label: s, props: { ...look, line_spacing: line, words: words(s), sentences: ss.length, text: s } });
    }
    for (const x of ss) out.push({ kind: "sentence", where: chapter, label: x, props: { words: words(x), has_citation: /\([^()]*\b(?:1[89]|20)\d\d[a-z]?\b[^()]*\)|\[\d+(?:\s*[,–-]\s*\d+)*\]/.test(x) || all(p.el, "footnoteReference").length > 0, has_number: /\d/.test(x), text: x } });
    for (const m of s.matchAll(QUANTITY)) {
      const sign = /\d([.,])\d/.exec(m[1])?.[1];
      out.push({ kind: "quantity", where: chapter, label: m[0].trim(), props: { unit: m[4], space_before_unit: !!m[3], decimal_sign: sign, uncertainty: !!m[2] } });
    }
  });

  // Capital letters in a row, without the ones everybody knows and Roman numerals.
  const known = /^(?:DIN|ISO|EN|DNA|RNA|USA|EU|UK|PDF|DOI|ISBN|URL|HTML|USB|LED|PC|AG|GMBH|OK|TV|NR|[IVXLCDM]+)$/;
  const abbr = uniq([...full.matchAll(/(?<![\p{L}\d-])(\p{Lu}{2,6}s?)(?![\p{L}\d])/gu)].map((m) => m[1].replace(/s$/, ""))).filter((a) => !known.test(a.toUpperCase()) && new RegExp(`(?<!\\p{Lu}\\s)${a}(?!\\s\\p{Lu}{2})`, "u").test(full));
  for (const a of abbr) {
    const inThere = (listed.abbreviation ?? []).some((x) => new RegExp(`(?<!\\p{L})${a}(?!\\p{L})`, "u").test(x));
    out.push({ kind: "abbreviation", where: "", label: a, props: { listed: inThere, explained: inThere || new RegExp(`\\(${a}s?\\)|${a}s?\\s*\\([^)]*\\p{L}{4}`, "u").test(full) } });
  }
  for (const c of chapters) {
    const s = c.ps.map(t).join("\n\n");
    // Lists and references have no text of their own to count.
    const bare = !c.ps.length;
    out.push({ kind: "section", where: c.title, label: c.title, props: { title: c.title, numbered: c.numbered, new_page: c.starts, words: bare ? undefined : words(s), paragraphs: bare ? undefined : c.ps.filter((p) => kindOf(p) === "body").length, text: s } });
  }
  const n = (k: FactKind) => out.filter((f) => f.kind === k).length;
  out.push({ kind: "document", where: "", label: "", props: { words: words(running.filter((p) => /^(?:body|list|quote|heading)$/.test(kindOf(p))).map(t).join("\n")), count_figure: n("figure"), count_table: n("table"), count_formula: n("formula"), count_reference: n("reference"), text: full } });
  return out;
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
