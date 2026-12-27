/** Holds a document against the rules and says, rule by rule, whether it fits and where it does not. */
import { analyse } from "../text";
import { mainRun, sameFont, type Kind, type Line, type Model, type Para } from "./model";
import { isPart, num, range, RULE_IDS, type FontRule, type RuleId, type Rules } from "./rules";
import { fixQuotes, fixSpaces } from "./typing";

export type Place = { text: string; where: string; value: string };
/** "open" means: cannot be told from this file. */
export type Result = { id: RuleId; state: "ok" | "bad" | "open"; found: string; places: Place[]; /** can be put right in a Word file or a text */ fix: boolean; note?: string };

const T = {
  de: {
    from: { pdf: "Lässt sich in einem PDF nicht sicher erkennen.", text: "Dafür braucht plumari die Word-Datei oder das PDF." },
    pt: (n: string) => `${n} pt`, exact: (n: string) => `fest ${n} pt`, about: (s: string) => `etwa ${s}`,
    align: { left: "linksbündig", right: "rechtsbündig", center: "zentriert", justify: "Blocksatz" }, noText: "Kein Fließtext gefunden",
    on: "Eingeschaltet", off: "Nicht eingeschaltet", hyphenPdf: "Wörter werden am Zeilenende getrennt",
    side: { top: "oben", bottom: "unten", left: "links", right: "rechts" }, wide: "Seiten im Querformat sind nicht geprüft.", margin: "Aus dem Abstand des Textes zum Seitenrand gemessen.", section: (n: number) => `Abschnitt ${n}`,
    there: "Vorhanden", missing: "Fehlt", at: { left: "links", center: "mittig", right: "rechts" }, noPlace: "Vorhanden. Wo sie stehen, schau bitte selbst nach.",
    level: (n: number) => `Ebene ${n}`, fake: (n: number) => `${n === 1 ? "Eine Zeile sieht" : `${n} Zeilen sehen`} aus wie eine Überschrift, ${n === 1 ? "hat" : "haben"} aber keine Formatvorlage. Weise sie in Word zu, dann stimmt auch das Inhaltsverzeichnis.`, noHeads: "Keine Überschriften gefunden",
    spacing: "Zeilenabstand", noFoot: "Keine Fußnoten gefunden", noQuote: "Keine eingerückten Zitate gefunden",
    units: { pages: ["Seite", "Seiten"], words: ["Wort", "Wörter"], chars: ["Zeichen", "Zeichen"] }, pages: "Alle Seiten zusammen, mit Deckblatt und Verzeichnissen. Die Zahl hat Word beim letzten Speichern in die Datei geschrieben.", pagesPdf: "Alle Seiten zusammen, mit Deckblatt und Verzeichnissen.", counted: "Text und Überschriften, ohne Deckblatt, Verzeichnisse, Tabellen und Fußnoten.", noCount: "In dieser Datei steht keine Seitenzahl. Speichere sie einmal in Word oder prüfe das PDF.",
    missingParts: (s: string) => `Fehlt: ${s}`, allThere: "Alle vorhanden", places: (n: number) => (n === 1 ? "1 Stelle" : `${n} Stellen`), clean: "Keine gefunden", quotesOk: "Einheitlich", also: "und andere", empty: "Leere Vorgabe, trag einen Wert ein.", letter: "US Letter", size: (w: string, h: string) => `${w} × ${h} cm`, tocHint: "In Word: Referenzen, Inhaltsverzeichnis.", page: (n: number) => `Seite ${n}`,
  },
  en: {
    from: { pdf: "Cannot be told for certain from a PDF.", text: "plumari needs the Word file or the PDF for this." },
    pt: (n: string) => `${n} pt`, exact: (n: string) => `fixed ${n} pt`, about: (s: string) => `about ${s}`,
    align: { left: "aligned left", right: "aligned right", center: "centred", justify: "justified" }, noText: "No running text found",
    on: "Switched on", off: "Not switched on", hyphenPdf: "Words are split at the end of lines",
    side: { top: "top", bottom: "bottom", left: "left", right: "right" }, wide: "Landscape pages are not checked.", margin: "Measured from the text to the edge of the page.", section: (n: number) => `Section ${n}`,
    there: "Present", missing: "Missing", at: { left: "left", center: "centred", right: "right" }, noPlace: "Present. Please look yourself where they stand.",
    level: (n: number) => `Level ${n}`, fake: (n: number) => `${n === 1 ? "One line looks" : `${n} lines look`} like a heading but ${n === 1 ? "has" : "have"} no heading style. Set it in Word, then the table of contents is right too.`, noHeads: "No headings found",
    spacing: "line spacing", noFoot: "No footnotes found", noQuote: "No indented quotations found",
    units: { pages: ["page", "pages"], words: ["word", "words"], chars: ["character", "characters"] }, pages: "All pages, with title page and lists. Word wrote this number into the file when it was last saved.", pagesPdf: "All pages, with title page and lists.", counted: "Text and headings, without title page, lists, tables and footnotes.", noCount: "This file does not say how many pages it has. Save it in Word once, or check the PDF.",
    missingParts: (s: string) => `Missing: ${s}`, allThere: "All present", places: (n: number) => (n === 1 ? "1 place" : `${n} places`), clean: "None found", quotesOk: "Consistent", also: "and others", empty: "Empty rule, enter a value.", letter: "US Letter", size: (w: string, h: string) => `${w} × ${h} cm`, tocHint: "In Word: References, Table of Contents.", page: (n: number) => `Page ${n}`,
  },
};

/** What a rule is about. Title pages and code are left out, tables and captions only keep the font. */
export const ABOUT = {
  font: ["body", "list", "quote", "heading", "title", "toc", "caption", "table", "foot", "references"] as Kind[],
  size: ["body", "list", "references"] as Kind[],
  line: ["body", "list"] as Kind[],
  align: ["body"] as Kind[],
  typing: ["body", "list", "quote", "heading", "title", "caption", "table", "foot"] as Kind[],
  length: ["body", "list", "quote", "heading"] as Kind[],
};
const is = (p: Para, k: Kind[]) => k.includes(p.kind);
/** A short line in the middle ("* * *") is meant that way. */
export const centred = (p: Para) => p.align === "center" && p.text.trim().length < 80;
export const sizeFits = (size: number, want: string) => {
  const r = range(want);
  return !r || (size >= r[0] - 0.01 && size <= r[1] + 0.01);
};
export const lineFits = (l: Line | null, want: number, pdf = false, most = want) => !!l && "times" in l && (pdf ? l.times >= want * 0.96 && l.times <= most * 1.27 : l.times > want - 0.03 && l.times < most + 0.03);

/** Of several allowed fonts the one that is used counts, otherwise the first. */
export function chosen(m: Model, fonts: FontRule[]): FontRule {
  const n = new Map<string, number>();
  for (const p of m.paras) if (is(p, ABOUT.size)) for (const r of p.runs) n.set(r.font, (n.get(r.font) ?? 0) + r.n);
  const used = [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  return fonts.find((f) => f.name.trim() && sameFont(f.name, used)) ?? fonts[0];
}
export const text = (m: Model) => m.paras.filter((p) => is(p, ABOUT.length) && p.text.trim()).map((p) => p.text.replace(/\ufffc/g, "").trim()).join("\n\n");

export function check(m: Model, rules: Rules, lang: "de" | "en"): Result[] {
  const t = T[lang];
  const f = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 });
  const f1 = new Intl.NumberFormat(lang, { maximumFractionDigits: 1 });
  const pdf = m.from === "pdf";
  const paras = m.paras.filter((p) => p.text.trim());
  const place = (p: Para, value: string): Place => ({ text: p.text.replace(/\ufffc/g, "").trim().replace(/\s+/g, " ").slice(0, 90), where: p.where, value });
  /** The values that do not fit, the most frequent first. */
  const values = (ps: Place[]) => {
    const n = new Map<string, number>();
    for (const p of ps) n.set(p.value, (n.get(p.value) ?? 0) + 1);
    const v = [...n].sort((a, b) => b[1] - a[1]).map(([k]) => k);
    return v.slice(0, 2).join(", ") + (v.length > 2 ? ` ${t.also}` : "");
  };
  const lineText = (l: Line | null) => (!l ? "" : "pt" in l ? t.exact(f.format(l.pt)) : pdf ? t.about(f1.format([1, 1.5, 2].find((x) => lineFits(l, x, true)) ?? l.times / 1.15)) : f.format(l.times));
  const open = (id: RuleId, found = m.from === "docx" ? "" : t.from[m.from]): Result => ({ id, state: "open", found, places: [], fix: false });
  const judge = (id: RuleId, bad: Place[], ok: string, fix = true, note?: string): Result => ({ id, state: bad.length ? "bad" : "ok", found: bad.length ? values(bad) : ok, places: bad, fix: bad.length > 0 && fix && m.from !== "pdf", note });

  const one: { [K in RuleId]: () => Result } = {
    fonts: () => {
      const list = rules.fonts!.filter((x) => x.name.trim() || range(x.size));
      if (!list.length) return open("fonts", t.empty);
      if (m.from === "text") return open("fonts");
      const want = chosen(m, list);
      const bad: Place[] = [];
      let seen = "";
      for (const p of paras) {
        const main = mainRun(p.runs);
        if (is(p, ABOUT.size) && main) seen ||= `${main.font} ${t.pt(f1.format(main.size))}`;
        const wrong = p.runs.filter((r) => (is(p, ABOUT.font) && want.name.trim() && !sameFont(r.font, want.name)) || (is(p, ABOUT.size) && !sizeFits(r.size, want.size)));
        const worst = mainRun(wrong);
        if (worst) bad.push(place(p, is(p, ABOUT.size) ? `${worst.font} ${t.pt(f1.format(worst.size))}` : worst.font));
      }
      return paras.some((p) => p.runs.length) ? judge("fonts", bad, seen || want.name) : open("fonts", t.noText);
    },
    line: () => {
      const want = range(rules.line);
      if (!want) return open("line", t.empty);
      if (m.from === "text") return open("line");
      const ps = paras.filter((p) => is(p, ABOUT.line) && p.line);
      return ps.length ? judge("line", ps.filter((p) => !lineFits(p.line, want[0], pdf, want[1])).map((p) => place(p, lineText(p.line))), lineText(ps[0].line)) : open("line", t.noText);
    },
    align: () => {
      if (m.from === "text") return open("align");
      const ps = paras.filter((p) => is(p, ABOUT.align) && p.align);
      return ps.length ? judge("align", ps.filter((p) => p.align !== rules.align && !centred(p)).map((p) => place(p, t.align[p.align!])), t.align[rules.align!]) : open("align", t.noText);
    },
    hyphen: () => (m.hyphen === null ? open("hyphen") : { id: "hyphen", state: m.hyphen ? "ok" : "bad", found: m.hyphen ? (pdf ? t.hyphenPdf : t.on) : t.off, places: [], fix: !m.hyphen && !pdf }),
    margins: () => {
      const r = rules.margins!;
      const sides = (["top", "bottom", "left", "right"] as const).filter((k) => num(r[k]));
      if (!sides.length) return open("margins", t.empty);
      const up = m.pages.map((p, i) => [p, i] as const).filter(([p]) => p.h >= p.w && !Number.isNaN(p.left));
      if (!up.length) return open("margins");
      const bad: Place[] = [];
      for (const [p, i] of up) {
        const off = sides.filter((k) => {
          const d = p[k] - num(r[k])!;
          // In a PDF only the text can be measured, and it seldom reaches the end of its page or line.
          const [lo, hi] = pdf ? [-0.2, k === "top" ? ((m.count ?? 0) < 4 ? 1.2 : 0.7) : k === "bottom" ? 1 : k === "right" ? 0.5 : 0.2] : [-0.06, 0.06];
          return d < lo || (d > hi && !r.least);
        });
        if (off.length) bad.push({ text: "", where: up.length > 1 ? t.section(i + 1) : "", value: off.map((k) => `${t.side[k]} ${f1.format(p[k])} cm`).join(", ") });
      }
      const [p] = up[0];
      return judge("margins", bad, sides.map((k) => `${t.side[k]} ${f1.format(p[k])}`).join(", ") + " cm", true, pdf ? t.margin : up.length < m.pages.length ? t.wide : undefined);
    },
    paper: () => {
      if (!m.pages.length) return open("paper");
      const [w, h] = rules.paper === "a4" ? [21, 29.7] : [21.59, 27.94];
      const fits = (a: number, b: number) => Math.abs(a - w) < 0.3 && Math.abs(b - h) < 0.3;
      const name = (a: number, b: number) => (Math.abs(Math.min(a, b) - 21) < 0.2 && Math.abs(Math.max(a, b) - 29.7) < 0.2 ? "A4" : Math.abs(Math.min(a, b) - 21.59) < 0.2 && Math.abs(Math.max(a, b) - 27.94) < 0.2 ? t.letter : t.size(f1.format(a), f1.format(b)));
      return judge("paper", m.pages.flatMap((p, i) => (fits(p.w, p.h) || fits(p.h, p.w) ? [] : [{ text: "", where: m.pages.length > 1 ? t.section(i + 1) : "", value: name(p.w, p.h) }])), name(w, h));
    },
    pageNumbers: () => {
      if (!m.numbers) return open("pageNumbers");
      const { there, at } = m.numbers, want = rules.pageNumbers!;
      const r: Result = { id: "pageNumbers", state: "bad", found: t.missing, places: [], fix: !pdf };
      if (!there) return r;
      if (want === "any" || at === want) return { ...r, state: "ok", found: at ? `${t.there}, ${t.at[at]}` : t.there, fix: false };
      return at ? { ...r, found: t.at[at] } : { ...r, state: "ok", found: t.noPlace, fix: false };
    },
    headings: () => {
      if (m.from !== "docx") return open("headings");
      const hs = paras.filter((p) => p.kind === "heading");
      const fake = hs.filter((p) => !p.level).length;
      const real = hs.filter((p) => p.level);
      const note = fake ? t.fake(fake) : undefined;
      if (!real.length) return { ...open("headings", t.noHeads), note };
      const bad = real.flatMap((p) => {
        const want = p.level! <= 3 ? rules.headings![`h${p.level}` as "h1"] : "";
        const w = want ? mainRun(p.runs.filter((r) => !sizeFits(r.size, want))) : undefined;
        return w ? [place(p, `${t.level(p.level!)}: ${t.pt(f1.format(w.size))}`)] : [];
      });
      const sizes = [1, 2, 3].flatMap((l) => { const r = mainRun(real.filter((p) => p.level === l).flatMap((p) => p.runs)); return r ? [`${t.level(l)}: ${t.pt(f1.format(r.size))}`] : []; });
      return judge("headings", bad, sizes.join(", "), true, note);
    },
    foot: () => small("foot", t.noFoot),
    quote: () => (pdf ? open("quote") : small("quote", t.noQuote)),
    length: () => {
      const r = rules.length!;
      const [min, max] = [num(r.min.replace(/[.,](?=\d{3}\b)/g, "")), num(r.max.replace(/[.,](?=\d{3}\b)/g, ""))];
      if (!min && !max) return open("length", t.empty);
      if (r.unit === "pages" && !m.count) return open("length", m.from === "text" ? undefined : t.noCount);
      const body = r.unit === "pages" ? "" : text(m);
      const n = r.unit === "pages" ? m.count! : r.unit === "words" ? analyse(body, lang).words : body.replace(/\n+/g, "").length;
      return { id: "length", state: (min && n < min) || (max && n > max) ? "bad" : "ok", found: `${f.format(n)} ${t.units[r.unit][n === 1 ? 0 : 1]}`, places: [], fix: false, note: r.unit !== "pages" ? (m.from === "text" ? undefined : t.counted) : pdf ? t.pagesPdf : t.pages };
    },
    toc: () => {
      const there = m.paras.some((p) => p.kind === "toc");
      return { id: "toc", state: there ? "ok" : "bad", found: there ? t.there : t.missing, places: [], fix: false, note: there || pdf ? undefined : t.tocHint };
    },
    parts: () => {
      const want = rules.parts!.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
      if (!want.length) return open("parts", t.empty);
      const heads = m.paras.map((p) => ({ ...p, text: p.text.trim() })).filter((p) => p.text && p.text.length < 90 && (p.kind === "toc" ? !/\d$/.test(p.text) : p.kind !== "cover" && p.kind !== "table"));
      const no = want.filter((w) => !heads.some((h) => isPart(h.text, w)));
      return { id: "parts", state: no.length ? "bad" : "ok", found: no.length ? t.missingParts(no.join(", ")) : t.allThere, places: [], fix: false };
    },
    quotes: () => typing("quotes", (s) => fixQuotes(s, rules.quotes!) !== s, t.quotesOk),
    spaces: () => (pdf ? open("spaces") : typing("spaces", (s) => fixSpaces(s) !== s, t.clean)),
  };
  function typing(id: "quotes" | "spaces", wrong: (s: string) => boolean, ok: string): Result {
    const bad = paras.filter((p) => is(p, ABOUT.typing) && wrong(p.text)).map((p) => place(p, ""));
    return { ...judge(id, bad, ok), found: bad.length ? t.places(bad.length) : ok };
  }
  function small(id: "foot" | "quote", none: string): Result {
    const r = rules[id]!;
    if (!range(r.size) && !num(r.line)) return open(id, t.empty);
    if (m.from === "text") return open(id);
    const ps = paras.filter((p) => p.kind === id && p.runs.length);
    if (!ps.length) return { ...open(id, none), state: "ok" };
    const say = (p: Para) => [range(r.size) && t.pt(f1.format(mainRun(p.runs.filter((x) => !sizeFits(x.size, r.size)))?.size ?? mainRun(p.runs)!.size)), num(r.line) && p.line && `${t.spacing} ${lineText(p.line)}`].filter(Boolean).join(", ");
    const off = ps.filter((p) => p.runs.some((x) => !sizeFits(x.size, r.size)) || (num(r.line) && p.line && !lineFits(p.line, num(r.line)!, pdf)));
    return judge(id, off.map((p) => place(p, say(p))), say(ps[0]));
  }
  return RULE_IDS.filter((id) => rules[id] !== undefined).map((id) => one[id]());
}
export const pageName = (n: number, lang: "de" | "en") => T[lang].page(n);
