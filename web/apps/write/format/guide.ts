/**
 * Reads the rules out of a guide's own words, by fixed patterns: "Zeilenabstand 1,5-zeilig, Fußnoten
 * 10 pt". Nothing is guessed: what is not understood is handed back, so people see what is left to them.
 */
import type { Model } from "./model";
import { plainPlan } from "./plain";
import { isPlan, unmet } from "./plan";
import { bare, whyNot } from "./why";
import { count, PARTS, type FontRule, type RuleId, type Rules } from "./rules";

export type Reading = { rules: Rules; /** the words a rule was read from */ from: Partial<Record<RuleId, string>>; /** sentences that ask for something plumari cannot check */ rest: string[] };

const FONTS = ["Times New Roman", "Arial Narrow", "Arial", "Calibri", "Cambria", "Garamond", "Georgia", "Helvetica", "Verdana", "Palatino Linotype", "Book Antiqua", "Century Schoolbook", "Computer Modern", "Courier New", "Tahoma", "Aptos", "Lucida Sans Unicode", "Trebuchet MS", "Open Sans", "Roboto",
  "Comic Sans MS", "Comic Sans", "Consolas", "Constantia", "Corbel", "Candara", "Segoe UI", "Franklin Gothic", "Century Gothic", "Gill Sans", "Futura", "Optima", "Baskerville", "Bookman Old Style", "Bodoni", "Didot", "Rockwell", "Lucida Sans", "Lucida Bright", "Latin Modern Roman", "Latin Modern", "Liberation Serif", "Liberation Sans", "Linux Libertine", "Libertinus Serif", "Noto Sans", "Noto Serif", "Source Sans Pro", "Source Serif Pro", "EB Garamond", "Lato", "Montserrat", "Univers", "Frutiger", "Minion Pro", "Myriad Pro", "Impact", "Perpetua", "TeX Gyre Termes", "CMU Serif", "Helvetica Neue"].sort((a, b) => b.length - a.length);
/** Any other font, when the word "Schriftart" or "font" stands in front of it. */
const GENERIC = /^(?:schrift\p{L}*|größe|gr\.|grad|zeilen\p{L}*|blocksatz|punkt|pt|in|im|und|oder|für|der|die|das|den|ein\p{L}*|seiten\p{L}*|fu(?:ß|ss)not\p{L}*|überschrift\p{L}*|text|haupttext|ist|sind|muss|soll\p{L}*|sein|darf|nicht|kein\p{L}*|nur|gut|gleich\p{L}*|lesbar\p{L}*|serif\p{L}*|sans-?serif|serifenlos\p{L}*|standard\p{L}*|üblich\p{L}*|gängig\p{L}*|frei\p{L}*|beliebig\p{L}*|wie|mit|ohne|wechsel\p{L}*|farb\p{L}*|size|line|the|a|an|must|should|be|is|and|or|for|of|with|easy|legible|readable|same|any|no|not|colou?r|style|to|throughout|consistent\p{L}*)$/iu;
function named(piece: string): { at: number; name: string } | null {
  const m = /(?<!\p{L})(?:schriftart|schrifttyp|schriftfamilie|schrift|typeface|font(?: family)?)(?:\s*[:=]\s*|\s+)(?:(?:ist|muss|soll|is|must be)\s+)?[„“"']?/iu.exec(piece);
  if (!m) return null;
  const words: string[] = [];
  for (const w of piece.slice(m.index + m[0].length).split(/\s+/)) {
    const x = w.replace(/[“”"',.;:]+$/, "");
    if (!/^\p{L}[\p{L}\d+-]*$/u.test(x) || GENERIC.test(x) || words.length === 4) break;
    words.push(x);
    if (x !== w) break;
  }
  // "Schrift schwarz" is no font. With "Schriftart" in front, small letters are fine too.
  if (!words.length || (!/^\p{Lu}/u.test(words[0]) && !/art|typ|famil/i.test(m[0])) || /^(?:schwarz|blau|rot|grün|grau|kursiv|fett|black|bold|italic)/i.test(words[0])) return null;
  return { at: m.index + m[0].length, name: words.map((x) => (x.length < 3 ? x.toUpperCase() : x[0].toUpperCase() + x.slice(1))).join(" ") };
}
const FONT = new RegExp(`(?<![\\p{L}])(${FONTS.join("|")}|Times(?!\\s*New)|Palatino|TNR)(?![\\p{L}])`, "giu");
const N = "\\d{1,2}(?:[.,]\\d{1,2})?";
const SIZE = new RegExp(`(${N})(?:\\s*(?:-|–|bis|to|or|oder|/|and|,)\\s*(${N}))?(?:,?\\s*(?:or|oder)\\s*(${N}))?\\s*-?\\s*(?:pt\\b|pkt\\b|punkte?\\b|points?\\b|p\\.|er[- ]schrift)`, "giu");
const LEN = new RegExp(`(\\d{1,2}(?:[.,]\\d{1,3})?|½|¼|¾)\\s*-?\\s*(cm|mm|inch(?:es)?\\b|zoll\\b|in\\.|″|"(?!\\p{L}))`, "giu");
const SPACED: [RegExp, string][] = [
  [/(?:1[.,]5|1\s?½|eineinhalb|anderthalb|one[- ]and[- ]a[- ]half)\s*-?\s*(?:zeilig|fach|zeilen|lines?|spac(?:ed|ing))?|anderthalbzeilig|eineinhalbzeilig/i, "1.5"],
  [/doppelt(?:er|em|en)?(?!\w*\s*anführ)|zweizeilig|double[- ]?(?:line[- ])?spac(?:ed|ing)|(?<![\d.,])2(?:[.,]0)?\s*-?\s*(?:zeilig|fach|lines?)/i, "2"],
  [/einzeilig|single[- ]?(?:line[- ])?spac(?:ed|ing)|(?<![\d.,])1(?:[.,]0)?\s*-?\s*(?:zeilig|fach|zeile\b|lines?\b)|einfach(?:er|em|en)?/i, "1"],
];
const SCOPES = {
  foot: /fu(?:ß|ss)note|footnote|endnote/i,
  quote: /block\s?zitat|block\s?quot|(?:einger(?:ü|ue)ckt|läng|lang)\p{L}*\s+(?:\p{L}+\s+)?zitat|zitate?n?\s+(?:ab|über|von mehr|mit mehr)|zitatblock|(?:long|indented)\s+quot/iu,
  h3: /(?:unter-?unterkapitel|(?:3\.|dritt\p{L}+)\s*(?:ebene|ordnung)|(?:heading|überschrift|level|ebene)\s*3(?![\d.,]*\d))/iu,
  h2: /(?:unterkapitel|unterüberschrift|sub-?headings?|(?:2\.|zweit\p{L}+)\s*(?:ebene|ordnung)|(?:heading|überschrift|level|ebene)\s*2(?![\d.,]*\d))/iu,
  h1: /(?:kapitelüberschrift|hauptüberschrift|chapter (?:title|heading)|(?:1\.|erst\p{L}+)\s*(?:ebene|ordnung)|(?:heading|überschrift|level|ebene)\s*1(?![\d.,]*\d))/iu,
  head: /überschrift|headings?\b/i,
  other: /deckblatt|titelblatt|title page|abbildung|tabelle|caption|captions|abstract\b|bibliograph|literaturverzeichnis|kopfzeile|superscript|formeln?\b|gleichung|equation|formula/i,
  body: /haupttext|fließtext|fliesstext|textkörper|im text\b|body|main text/i,
};
type Scope = keyof typeof SCOPES;
const TOPIC: [RegExp, "line" | "size" | "margin"][] = [
  [/zeilenabst|zeilig|line[- ]?spacing|spac(?:ed|ing)\b/i, "line"],
  [/schrift(?:gr|grad)|font[- ]?size|point size|\bpt\b|punkt\b/i, "size"],
  [/r(?:a|ä)nd(?:er|ern|es)?\b|rand(?:abst|breite)|seitenabst|korrekturrand|margins?\b/i, "margin"],
];
const SIDE: [RegExp, ("top" | "bottom" | "left" | "right")[]][] = [
  [/\b(?:oben|top|oberer)\b/giu, ["top"]],
  [/\b(?:unten|bottom|unterer)\b/giu, ["bottom"]],
  [/\b(?:links|left|linker)\b/giu, ["left"]],
  [/\b(?:rechts|right|rechter)\b/giu, ["right"]],
];
const REST = /alle[nr]?\s+(?:anderen|übrigen)|ansonsten|sonst|(?:all\s+)?(?:the\s+)?(?:other|remaining)/giu;

/** "höchstens eine Seite": numbers in words, only behind a limit. */
const LIMIT = /((?:höchstens|maximal|nicht (?:mehr|länger) als|mindestens|at most|no (?:more|longer) than|up to)\s+)(eine|zwei|drei|one|two|three)(?=\s+(?:din[- ]a4[- ])?(?:seiten?|pages?)(?!\p{L}))/giu;
/** Sentences, but "2.5 cm", "12 pt. und", "z. B." and "ca. 3" stay together. */
function split(text: string): string[] {
  return text
    .replace(/\u00ad/g, "").replace(/[\u00a0\u202f]/g, " ")
    .split(/\r?\n|[•▪·●]\s/)
    .flatMap((l) => l.split(/(?<!\b(?:z|B|b|d|h|u|a|ca|max|min|bzw|ggf|evtl|inkl|incl|sog|pt|Pt|pkt|Pkt|p|bspw|Std|Nr|vgl|e\.g|i\.e)|(?<![.,\d\p{L}])\d)\.\s+(?=[\p{Lu}(„"])|(?<=\b(?:pt|Pt|pkt|Pkt))\.\s+(?=\p{Lu}(?!nd))|[!?]\s+/u))
    .map((l) => l.replace(/^\s*(?:[-–*○]|\d{1,2}[.)])\s+(?=\S)/, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
}
/**
 * A page copied from a PDF breaks every sentence at the edge of the paper, and its table of contents would
 * name rules that are only headings. A list of short notes stays as it is.
 */
export function unwrap(text: string): string {
  const out: string[] = [];
  let open = false;
  for (const l of text.split(/\r?\n/)) {
    if (/\.{4,}\s*\d*\s*$/.test(l)) { open = false; continue; }
    // Two rules without a full stop stay two: the sentence has to be visibly unfinished.
    const last = out.at(-1) ?? "";
    const goes = /^\s*[\p{Ll}\d(]/u.test(l) || last.lastIndexOf("(") > last.lastIndexOf(")") || /(?<!\p{L})(?:der|die|das|den|dem|des|ein|eine[nmrs]?|und|oder|mit|von|vom|zu|zum|zur|in|im|an|am|auf|bei|für|aus|nach|als|bis|sind|ist|werden|muss|müssen|the|an?|and|or|of|to|with|for|by|at|is|are|must)\s*$/iu.test(last);
    if (open && goes && /^\s*\S/.test(l) && !/^\s*(?:[-–*•○▪·●]|\d{1,2}(?:\.\d+)*[.)]?|\p{L}\))\s|^\s*\p{Lu}[\p{L} -]{2,30}:/u.test(l)) out.push(`${out.pop()!.trimEnd()} ${l.trim()}`);
    else out.push(l);
    // Only a line as long as the page goes on in the next one. A number at its start may still belong to it.
    open = l.trim().length >= 70 && !/[.:;!?]["“”)]?\s*$/.test(l.replace(/(?:z\. ?B|bzw|ca|ggf|d\. ?h)\.\s*$/, "x"));
  }
  return out.join("\n");
}
const scopesOf = (t: string): Scope[] => {
  const got = (Object.keys(SCOPES) as Scope[]).filter((k) => SCOPES[k].test(t));
  // "Unterkapitel" also holds "Kapitel", a level is more exact than "headings".
  if (got.some((k) => k === "h1" || k === "h2" || k === "h3")) return got.filter((k) => k !== "head");
  return got;
};
const dot = (s: string) => s.replace(",", ".");
const show = (n: number, lang: string) => String(Math.round(n * 100) / 100).replace(".", lang === "de" ? "," : ".");

/** What each rule covers, in the names that plans use. */
const COVERS: Record<RuleId, string[]> = {
  fonts: ["font", "size"], line: ["line_spacing"], align: ["align"], hyphen: ["hyphenation"], margins: ["margin_top"], paper: ["a4"], pageNumbers: ["page_numbers"], headings: ["size"], foot: ["size", "line_spacing"], quote: ["size", "line_spacing", "indent_left"],
  length: ["words"], toc: ["toc"], parts: ["title"], quotes: [], spaces: [],
};
/** Parts of a sentence that the rules read from it leave out: "16 pt fett" is more than a size. */
export const gaps = (s: string, rules: Rules) => unmet(s, new Set((Object.keys(rules) as RuleId[]).flatMap((k) => COVERS[k] ?? [])));

export function readGuide(pasted: string, lang: string): Reading {
  const text = unwrap(pasted);
  const r = scan(text, lang), used = r.used.filter((s) => { const own = scan(s, lang).rules; return Object.keys(own).length > 0 && gaps(s, own).length > 0; });
  // Examples behind a rule are no rules, but they say what is meant, so the sentence keeps them.
  const whole = new Map(text.split("\n").flatMap((l) => { const [one, more] = split(bare(l)); return one && !more ? [[one, l.replace(/^\s*(?:[-–*•○]|\d{1,2}[.)])\s+/, "").replace(/\s+/g, " ").trim()] as const] : []; }));
  return { rules: r.rules, from: r.from, rest: [...new Set([...r.rest, ...used].map((s) => whole.get(s) ?? s))] };
}
/** The words of a guide that is a file. */
export const guideText = (m: Model) => m.paras.filter((p) => p.kind !== "toc" && p.text.trim()).map((p) => p.text.replace(/\ufffc/g, "").replace(/(\p{Ll})[-\u00ad‐] (?!(?:und|oder|bzw|and|or)\b)(\p{Ll})/gu, "$1$2").replace(/\s+/g, " ").trim()).join("\n");
/** What asks for something. Everything else in a long guide explains. */
export const demands = (s: string) => /(?<!\p{L})(?:muss|müssen|soll|sollen|sollte|sollten|darf|dürfen|bitte|vermeiden|vermeide|empfohlen|empfiehlt|erforderlich|mindestens|höchstens|maximal|must|shall|should|may not|required?|please|avoid|recommended|at (?:least|most))(?!\p{L})|(?<!\p{L})(?:ist|sind|is|are)(?!\p{L}).*(?<!\p{L})(?:zu|to)(?!\p{L})/iu.test(s);
const THING = /(?<!\p{L})(?:tabellen?|abbildung(?:en)?|bild(?:er)?|gra(?:f|ph)iken?|diagramme?|formeln?|gleichung(?:en)?|fußnoten?|überschrift(?:en)?|(?:unter)?kapitel|abschnitte?|abs(?:a|ä)tze?|gliederung\p{L}*|abkürzung(?:en)?|einheiten|zitate?n?|quellen?|literaturangaben?|tables?|figures?|formulas?|equations?|footnotes?|headings?|chapters?|sections?|paragraphs?|abbreviations?|units|quotations?|sources?|references?)(?!\p{L})/iu;
const SHOWS = /unternummer|unterpunkt|beschrift|mit (?:einer|der|ihrer) quelle|verzeichnis\p{L}* .*(?:verwend|zitier)|beim ersten|(?:erste|neue)[nr]? (?:mal|seite)|ausgeschrieben|leerzeichen|caption|first (?:use|time)|spelled out/iu;
const LOOSE = /nicht (?:erforderlich|notwendig|nötig)|ratsam|(?<!\p{L})(?:kann|können|falls|may|can|if)(?!\p{L})|not (?:required|necessary)/iu;
/** A limit in words or levels, a year, a word in quotes, one spelling and not the other: that shows without naming a thing. */
const MEASURED = /(?:höchstens|maximal|mindestens|(?:mehr|länger|weniger|kürzer) als|at most|at least|(?:more|longer|fewer|less) than) (?:\d+|\p{L}+) (?:w(?:ö|o)rte?r?|ebenen|words|levels)(?!\p{L})|(?:vor|nach|before|after) (?:dem jahr )?(?:19|20)\d\d|(?:wort|wörter|begriffe?|words?|terms?) ["„“].+["“”].*(?:nicht|kein|vermeid|vorkommen|not|avoid|appear)|(?<!\p{L})in \p{L}{1,4} .{0,20}(?:nie|nicht|never|not) in \p{L}{1,4}(?!\p{L})/iu;
/**
 * A guide of many pages asks for a lot that no file shows. Only a sentence that names a thing plumari finds
 * in a file, and something about it that shows there, becomes a row. All others stay in one list to unfold.
 */
export const checkable = (s: string) => isPlan(plainPlan(s) ?? undefined) || (s.length <= 180 && !whyNot(s) && !LOOSE.test(s) && (MEASURED.test(s) || (THING.test(s) && (SHOWS.test(s) || unmet(s, new Set()).length > 0))));
/** How many sentences or notes somebody wrote. */
export const pieces = (text: string) => split(text).length;

function scan(text: string, lang: string): Reading & { used: string[] } {
  const rules: Rules = {}, from: Reading["from"] = {}, rest: string[] = [];
  const note = (id: RuleId, s: string) => {
    from[id] ??= s.slice(0, 240);
  };
  const fonts: FontRule[] = [];
  const open = new Set<Scope>();
  const sizes: Partial<Record<Scope, number[]>> = {}, lines: Partial<Record<Scope, string>> = {}, where: Partial<Record<Scope, string>> = {};
  const margin: Partial<Record<"top" | "bottom" | "left" | "right", number>> = {};
  let least = false, topic: "line" | "size" | "margin" | "" = "";
  const lengths: { unit: "pages" | "words" | "chars"; min: number | null; max: number | null; s: string }[] = [];
  const parts = new Set<string>(), taken: string[] = [];
  // A few notes typed by hand are all meant as rules, a pasted page also has titles and explanations.
  const all = split(text.split("\n").map(bare).join("\n")), notes = all.length <= 8;

  for (const s of all) {
    const before = JSON.stringify([rules, fonts, sizes, lines, margin, least, lengths.length, [...parts]]);
    const found = TOPIC.filter(([re]) => re.test(s)).map(([, k]) => k);
    const isMargin = found.includes("margin") || (!found.length && (topic === "margin" ? SIDE.some(([re]) => s.search(re) >= 0) : /^(?:links|rechts|oben|unten|left|right|top|bottom)\b[^.]{0,40}\d/i.test(s)));

    // Margins: sides and lengths in the order they are named.
    if (isMargin && !/insgesamt|zusammen|in total|einr(?:ü|u)ck|indent/i.test(s)) {
      const all = s.replace(/\([^)]*\b(?:or|oder)\b[^)]*\)/gi, "");
      const marks: { at: number; sides?: ("top" | "bottom" | "left" | "right")[]; rest?: true; cm?: number }[] = [];
      for (const [re, sides] of SIDE) for (const m of all.matchAll(re)) marks.push({ at: m.index, sides });
      for (const m of all.matchAll(REST)) marks.push({ at: m.index, rest: true });
      for (const m of all.matchAll(LEN)) {
        const n = ({ "½": 0.5, "¼": 0.25, "¾": 0.75 } as Record<string, number>)[m[1]] ?? Number(dot(m[1]));
        const cm = /^cm/i.test(m[2]) ? n : /^mm/i.test(m[2]) ? n / 10 : n * 2.54;
        if (cm >= 0.5 && cm <= 10) marks.push({ at: m.index, cm });
      }
      marks.sort((a, b) => a.at - b.at);
      const SIDES = ["top", "bottom", "left", "right"] as const;
      const first = marks.find((m) => m.cm !== undefined);
      if (first) {
        if (/mindestens|at least|minimum|wenigstens/i.test(s)) least = true;
        // "2,5 cm links und rechts" names the length first, "links und rechts 2,5 cm" the sides.
        const suffix = marks[0] === first && marks.length > 1;
        const list = suffix ? [...marks].reverse() : marks;
        let wait: (typeof SIDES)[number][] = [], others = false;
        const late: number[] = [];
        for (const m of list) {
          if (m.sides) wait.push(...m.sides);
          else if (m.rest) others = true;
          else {
            if (others) late.push(m.cm!);
            else for (const k of wait.length ? wait : marks.some((x) => x.sides) ? [] : SIDES) margin[k] ??= m.cm!;
            wait = [];
            others = false;
          }
        }
        for (const cm of late) for (const k of SIDES) margin[k] ??= cm;
        note("margins", s);
      }
    }

    // Font, size and line spacing: each piece belongs to the text it names, or to the label in front.
    const label = /^([^:]{2,60}):/.exec(s)?.[1] ?? "";
    const pieces = s.split(/;|\(|\)|(?<!\d),|,(?!\s*(?:(?:or|oder)\s*)?\d)|\s[–-]\s|(?<=(?:pt|punkt|zeilig|fach)\.?)\s+(?:und|and)\s+(?=\d|ein|in\b)/i);
    // "Lange Zitate werden eingerückt, einzeilig in 10 pt gesetzt" speaks of quotations all along.
    const led = scopesOf(label).length ? scopesOf(label) : pieces.length > 1 && !scopesOf(s).includes("body") && scopesOf(pieces[0]).length && scopesOf(s).length === scopesOf(pieces[0]).length ? scopesOf(pieces[0]) : [];
    let line = found.includes("line") || (topic === "line" && !found.length);
    for (const piece of pieces) {
      const own = scopesOf(piece);
      const scope: Scope[] = own.length ? own : led.length ? led : ["body"];
      const names = [...piece.matchAll(FONT)].map((m) => ({ at: m.index, name: /^(times|tnr)$/i.test(m[1]) ? "Times New Roman" : /^palatino$/i.test(m[1]) ? "Palatino Linotype" : /^comic sans/i.test(m[1]) ? "Comic Sans MS" : FONTS.find((f) => f.toLowerCase() === m[1].toLowerCase()) ?? m[1] }));
      const other = names.length ? null : named(piece);
      if (other) names.push(other);
      // "6 pt Abstand" is no size of letters.
      const apart = /(?<!zeilen)abst(?:a|ä)nd|spacing (?:before|after)|space (?:before|after)/i.test(piece) && !/schriftgr/i.test(piece);
      const got = apart ? [] : [...piece.matchAll(SIZE)].map((m) => ({ at: m.index, n: [m[1], m[2], m[3]].filter(Boolean).map((x) => Number(dot(x))).filter((n) => n >= 6 && n <= 40) })).filter((x) => x.n.length);
      // "Arial 11 oder Times New Roman 12"
      for (const f of names) {
        const m = /^[\p{L} ]+,?\s*\(?(\d{1,2}(?:[.,]5)?)(?![.,]?\d|\s*(?:cm|mm|-?\s*(?:zeil|fach|line)))/u.exec(piece.slice(f.at));
        const n = m ? Number(dot(m[1])) : 0;
        if (n >= 6 && n <= 40 && !got.some((g) => g.at === f.at + m![0].length - m![1].length)) got.push({ at: f.at + m![0].length - m![1].length, n: [n] });
      }
      got.sort((a, b) => a.at - b.at);
      // "Schriftgröße: 12" without a unit
      if (!got.length && /schriftgr|font[- ]?size/i.test(piece)) {
        const m = /(?:schriftgr\p{L}*|font[- ]?size)\D{0,25}?(\d{1,2}(?:[.,]5)?)(?!\s*(?:cm|mm|[.,]?\d|-?\s*zeil))/iu.exec(piece);
        if (m && Number(dot(m[1])) >= 6) got.push({ at: m.index, n: [Number(dot(m[1]))] });
      }
      // "Schriftgröße ist 12 im Text, 10 in den Fußnoten"
      if (!got.length && found.includes("size") && own.length && !/[.,]\d/.test(piece)) {
        const m = /(?<![\d.,])(\d{1,2})(?=\s+(?:in|im|für|for)\b)/iu.exec(piece);
        if (m && Number(m[1]) >= 6 && Number(m[1]) <= 40) got.push({ at: m.index, n: [Number(m[1])] });
      }
      if (got.length && /nicht (?:unter|kleiner)|or (?:larger|more|above)|mindestens|at least|oder größer/i.test(piece)) for (const k of scope) open.add(k);
      if (scope.includes("body") || (names.length && !own.length && !led.length)) {
        for (const [i, f] of names.entries()) {
          const own = got.find((g) => g.at > f.at && g.at < (names[i + 1]?.at ?? Infinity) && names.length > 0);
          const old = fonts.find((x) => x.name === f.name);
          const paired = own && (names.length === 1 || got.length > 1);
          if (!old) fonts.push({ name: f.name, size: paired ? span(own.n, lang) : "" });
          else if (paired && !old.size) old.size = span(own.n, lang);
          note("fonts", s);
        }
      }
      if (got.length && !(scope.includes("body") && names.length && got.length > 1))
        for (const k of scope) if (k !== "other") {
          sizes[k] = [...(sizes[k] ?? []), ...got.flatMap((g) => g.n)];
          where[k] ??= s;
          if (k === "body") note("fonts", s);
        }
      if (/zeilenabst|zeilig|spac(?:ed|ing)/i.test(piece)) line = true;
      if (line && !/zwischen|between|leerzeile|abs(?:a|ä)tz(?:e|en)?\b/i.test(piece)) {
        const clean = piece.replace(SIZE, " ").replace(LEN, " ").replace(/\d+\s*(?:seiten|wörter|zeilen lang)/gi, " ");
        const hit = SPACED.find(([re]) => re.test(clean))?.[1] ?? dot(/(?:zeilenabst\p{L}*|line[- ]?spacing|fu(?:ß|ss)noten|haupttext|fließtext)\D{0,30}?(\d[.,]\d{1,2})(?!\d)/iu.exec(clean)?.[1] ?? "");
        // "1,2 bis 1,5-zeilig"
        const two = /(?<![\d.,])([12](?:[.,]\d{1,2})?)\s*(?:-|–|bis|to)\s*([12](?:[.,]\d{1,2})?)\s*-?\s*(?:zeilig|fach|lines?\b|spac)|zeilenabst\p{L}*\D{0,20}([12][.,]\d{1,2})\s*(?:-|–|bis)\s*([12](?:[.,]\d{1,2})?)/iu.exec(clean);
        if (hit) for (const k of scope) if (k !== "other" && !lines[k]) {
          lines[k] = two && k === "body" ? span([two[1] ?? two[3], two[2] ?? two[4]].map((x) => Number(dot(x))), lang) : show(Number(hit), lang);
          where[k] ??= s;
          if (k === "body") note("line", s);
        }
      }
    }
    if (found.length) topic = found[found.length - 1];

    const scope = scopesOf(s);
    const aside = scope.some((k) => k === "h1" || k === "h2" || k === "h3" || k === "head" || k === "quote" || k === "foot" || k === "other");
    if (!rules.align && !aside) {
      const just = /blocksatz|(?<!left[- ]|right[- ])justified/i.test(s), left = /linksbündig|flattersatz|left[- ](?:justified|aligned)|flush left|ragged right/i.test(s);
      const no = /kein(?:en)?\s+blocksatz|not\s+(?:be\s+)?justified/i.test(s);
      if (no || (left && !just)) { rules.align = "left"; note("align", s); }
      else if (just && !left) { rules.align = "justify"; note("align", s); }
    }
    if (/silbentrennung|hyphenation/i.test(s) && !/(?:keine|ohne|no|without)\s+(?:automatische\s+)?(?:silbentrennung|hyphenation)/i.test(s)) { rules.hyphen = true; note("hyphen", s); }
    if (/din[\s-]*a\s?4(?![\s-]*seite)/i.test(s)) { rules.paper ??= "a4"; note("paper", s); }
    else if (/8\s?(?:½|\.5|1\/2)\s*["″]?\s*(?:x|×|by)\s*11|letter[- ]size/i.test(s)) { rules.paper ??= "letter"; note("paper", s); }
    if (/seitenzahl|seitennumm|paginier|seiten\s+(?:sind|werden|müssen)\b.*nummerier|page numbers?|number(?:ed)? pages/i.test(s) && !/zitat|quelle|literatur|gliederungspunkt|überschrift|direkte|citation|beleg|autor|author/i.test(s) && !/verzeichnis\b.*\bmit\s+(?:\p{L}+\s+)?seitenzahl/iu.test(s)) {
      const right = /rechts|right/i.test(s), mid = /mittig|zentriert|mitte\b|cent(?:er|re)/i.test(s);
      if (!rules.pageNumbers || rules.pageNumbers === "any") rules.pageNumbers = right === mid ? "any" : mid ? "center" : "right";
      note("pageNumbers", s);
    }
    if (/(?:deutsche|typogra(?:f|ph)ische)\p{L}*[“"”]?\s+anführungszeichen/iu.test(s)) { rules.quotes = "de"; note("quotes", s); }
    if (/inhaltsverzeichnis|table of contents/i.test(s)) { rules.toc = true; note("toc", s); }

    // Parts of the paper: only from a sentence that lists several, "ggf." and "optional" do not count.
    const listed = s.replace(/(?:ggf\.|gegebenenfalls|evtl\.|eventuell|optional\p{L}*|if applicable)[^,;]*/giu, "").split(/[,;:/]|\s(?:und|and|sowie|bzw\.)\s/).map((x) => x.trim().replace(/^(?:.*\s)?(?:sind|umfasst|enthält|beinhaltet|ebenso|are|includes?|contains?)\s+/iu, "").replace(/^(?:ein(?:e|en)?|der|die|das|the|an?|unterschriebene)\s+/i, "")).flatMap((x) => PARTS.filter((p) => p.is.test(x)));
    if (listed.length >= 2) { for (const p of listed) parts.add(p[lang === "de" ? "de" : "en"]); note("parts", s); }

    // Length: the paper as a whole, not its introduction and not a quotation.
    if (!/einleitung|fazit|schluss|zitat|quot|kapitel|abstract|deckblatt|introduction|zusammenfassung|diskussion|ergebnis|theorie|abs(?:a|ä)tz|exposé|(?<!\p{L})s(?:a|ä)tze?\b|sentence|paragraph/iu.test(s)) {
      const about = /brief|bericht|bewerbung|schreiben(?!\s+sie)|text\b|letter|report|umfang|länge|lang\b|seminar|hausarbeit|thesis|arbeit\b|length|essay|dissertation|paper|zeichen|words/i.test(s);
      for (const m of about ? s.replace(LIMIT, (_, a: string, n: string) => a + ({ zwei: 2, two: 2, drei: 3, three: 3 }[n.toLowerCase()] ?? 1)).matchAll(/(max(?:imal|\.)?|höchst(?:ens|grenze von)|obergrenze von|nicht (?:mehr|länger) als|no longer than|up to|at most|no more than|mindestens|min(?:destens|\.)|at least|wenigstens)?\s*(?:ca\.\s*|etwa\s*|about\s*)?(\d[\d., ]*\d|\d)\s*(?:(?:-|–|bis(?: maximal)?|to|(?<=(?:zwischen|between)\s[\d., ]{1,12})(?:und|and))\s*(?:max\.\s*|maximal\s*)?(\d[\d., ]*\d|\d)\s*)?(seiten?|pages?|wörter|worte|words|zeichen|characters)(?!\p{L})/giu) : []) {
        const [a, b] = [count(m[2]), m[3] ? count(m[3]) : null];
        if (!a) continue;
        const unit = /^(?:seite|page)/i.test(m[4]) ? "pages" as const : /^(?:w)/i.test(m[4]) ? "words" as const : "chars" as const;
        const under = /nicht\s+(?:zu\s+)?überschr|not exceed/i.test(s), over = /nicht\s+(?:zu\s+)?unterschr/i.test(s);
        const low = over || /^(?:min|at least|wenig)/i.test(m[1] ?? "");
        // "25.000 Zeichen" is usually meant with ten percent either way.
        const [min, max] = b ? [a, b] : m[1] || under || over ? (low ? [a, null] : [null, a]) : [Math.round(a * 0.9), Math.round(a * 1.1)];
        lengths.push({ unit, min, max, s });
      }
    }
    const after = JSON.stringify([rules, fonts, sizes, lines, margin, least, lengths.length, [...parts]]);
    const used = Object.values(from).includes(s.slice(0, 240));
    if (before !== after || used) taken.push(s);
    else if ((notes && /\p{L}{3}/u.test(s)) || (s.length > 12 && /\d|muss|müssen|soll|must|should|nicht|darf|bitte|werden|\bsind\b|\bzu [a-zäöüß]+e?n\b|\b[a-zäöüß]+zu[a-zäöüß]+en\b|empf|gehör(?:t|en)|braucht|brauchen|verwende|schreib|vermeide|(?<!\p{L})(?:jede[rsnm]?|alle|kein(?:e[nmrs]?)?|nur|immer|nie|ohne|höchstens|mindestens)(?!\p{L})|require|shall|please|recommend|\b(?:needs?|every|each|avoid|never|only)\b/iu.test(s)) || plainPlan(s)) rest.push(s);
  }

  const size = (k: Scope) => (sizes[k]?.length ? span(sizes[k], lang) + (open.has(k) && new Set(sizes[k]).size === 1 ? "+" : "") : "");
  const body = size("body");
  if (fonts.length) rules.fonts = fonts.slice(0, 6).map((f) => ({ ...f, size: f.size || body }));
  else if (body) rules.fonts = [{ name: "", size: body }];
  if (lines.body) rules.line = lines.body;
  for (const k of ["foot", "quote"] as const)
    if (sizes[k] || lines[k]) {
      rules[k] = { size: size(k), line: lines[k] ?? "" };
      note(k, where[k] ?? "");
    }
  if (sizes.h1 || sizes.h2 || sizes.h3 || sizes.head?.length === 1) {
    const any = sizes.head?.length === 1 ? span(sizes.head, lang) : "";
    rules.headings = { h1: size("h1") || any, h2: size("h2") || any, h3: size("h3") || any };
    note("headings", where.h1 ?? where.h2 ?? where.h3 ?? where.head ?? "");
  }
  if (Object.keys(margin).length) {
    const cm = (k: keyof typeof margin) => (margin[k] === undefined ? "" : show(margin[k], lang));
    rules.margins = { top: cm("top"), bottom: cm("bottom"), left: cm("left"), right: cm("right"), least };
  }
  // Several lengths for several courses: which one counts is not ours to decide.
  const kinds = new Set(lengths.map((l) => `${l.unit}${l.min}${l.max}`));
  if (kinds.size === 1) {
    const l = lengths[0];
    rules.length = { unit: l.unit, min: l.min ? String(l.min) : "", max: l.max ? String(l.max) : "" };
    note("length", l.s);
  } else for (const l of lengths) if (!rest.includes(l.s)) rest.push(l.s);
  if (parts.size) rules.parts = [...parts].join(", ");
  return { rules, from, rest: [...new Set(rest)], used: taken };
}

const span = (n: number[], lang: string) => {
  const [a, b] = [Math.min(...n), Math.max(...n)];
  return a === b ? show(a, lang) : `${show(a, lang)}-${show(b, lang)}`;
};
