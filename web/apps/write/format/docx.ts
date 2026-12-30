/**
 * Opens a Word file, says how every paragraph really looks (direct formatting, styles, defaults and
 * theme, in the order Word applies them) and corrects it. Only the parts that change are written
 * again, everything else in the file stays as it was.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { isReferences } from "./rules";
import { MONO, SYMBOLS, type Kind, type Line, type Model, type Numbers, type Page, type Para, type Run } from "./model";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const REL = "http://schemas.openxmlformats.org/package/2006/relationships";
const TYPES = "http://schemas.openxmlformats.org/package/2006/content-types";
const CM = 1440 / 2.54;
const MAX_XML = 60 * 1024 * 1024;
/** Pictures and the like. */
const MAX_REST = 800_000_000;

export class DocxProblem extends Error {
  constructor(readonly why: "old" | "locked" | "broken") {
    super(why);
  }
}

// Small helpers around the w: namespace.
const kids = (el: Element, name?: string) => [...el.children].filter((c) => c.namespaceURI === W && (!name || c.localName === name));
const kid = (el: Element | null | undefined, name: string) => (el ? kids(el, name)[0] : undefined);
const val = (el: Element | null | undefined, name = "val") => el?.getAttributeNS(W, name) ?? null;
const put = (el: Element, name: string, v: string) => el.setAttributeNS(W, `${el.prefix ?? "w"}:${name}`, v);
const drop = (el: Element, name: string) => el.removeAttributeNS(W, name);
const on = (el: Element | undefined) => !!el && !/^(?:0|false|off|none)$/.test(val(el) ?? "1");
const all = (root: Element | Document, name: string) => [...root.getElementsByTagNameNS(W, name)];

/** Word refuses files whose elements are in the wrong order. */
const ORDER: Record<string, string[]> = {
  pPr: "pStyle keepNext keepLines pageBreakBefore framePr widowControl numPr suppressLineNumbers pBdr shd tabs suppressAutoHyphens kinsoku wordWrap overflowPunct topLinePunct autoSpaceDE autoSpaceDN bidi adjustRightInd snapToGrid spacing ind contextualSpacing mirrorIndents suppressOverlap jc textDirection textAlignment textboxTightWrap outlineLvl divId cnfStyle rPr sectPr pPrChange".split(" "),
  rPr: "ins del moveFrom moveTo rStyle rFonts b bCs i iCs caps smallCaps strike dstrike outline shadow emboss imprint noProof snapToGrid vanish webHidden color spacing w kern position sz szCs highlight u effect bdr shd fitText vertAlign rtl cs em lang eastAsianLayout specVanish oMath rPrChange".split(" "),
  sectPr: "headerReference footerReference footnotePr endnotePr type pgSz pgMar paperSrc pgBorders lnNumType pgNumType cols formProt vAlign noEndnote titlePg textDirection bidi rtlGutter docGrid printerSettings sectPrChange".split(" "),
  style: "name aliases basedOn next link autoRedefine hidden uiPriority semiHidden unhideWhenUsed qFormat locked personal personalCompose personalReply rsid pPr rPr tblPr trPr tcPr tblStylePr".split(" "),
  settings: "writeProtection view zoom removePersonalInformation removeDateAndTime doNotDisplayPageBoundaries displayBackgroundShape printPostScriptOverText printFractionalCharacterWidth printFormsData embedTrueTypeFonts embedSystemFonts saveSubsetFonts saveFormsData mirrorMargins alignBordersAndEdges bordersDoNotSurroundHeader bordersDoNotSurroundFooter gutterAtTop hideSpellingErrors hideGrammaticalErrors activeWritingStyle proofState formsDesign attachedTemplate linkStyles stylePaneFormatFilter stylePaneSortMethod documentType mailMerge revisionView trackRevisions doNotTrackMoves doNotTrackFormatting documentProtection autoFormatOverride styleLockTheme styleLockQFSet defaultTabStop autoHyphenation consecutiveHyphenLimit hyphenationZone doNotHyphenateCaps".split(" "),
};
/** The child of that name, made in the right place if it is missing. */
function ensure(el: Element, name: string): Element {
  const old = kid(el, name);
  if (old) return old;
  const order = ORDER[el.localName] ?? [];
  const at = order.indexOf(name);
  const made = el.ownerDocument.createElementNS(W, `${el.prefix ?? "w"}:${name}`);
  // Properties always come first in paragraphs and runs.
  if (name === "pPr" && el.localName === "p") el.insertBefore(made, el.firstChild);
  else if (name === "rPr" && el.localName === "r") el.insertBefore(made, el.firstChild);
  else el.insertBefore(made, [...el.children].find((c) => c.namespaceURI !== W || order.indexOf(c.localName) > at || !order.includes(c.localName)) ?? null);
  return made;
}

/** Stands for something that is not text. */
export const HOLD = "\ufffc";
const words = (runs: DRun[]) => {
  const t = runs.map((r) => r.text).join("");
  return /[^\s\ufffc]/.test(t) ? t : "";
};

type Style = { id: string; name: string; type: string; el: Element; base: string | null };
type Rel = { id: string; type: string; target: string };
type DRun = { el: Element; text: string };
/** A paragraph with its place in the file. `other` ones are not judged, but must not change by accident. */
export type P = { el: Element; part: string; runs: DRun[]; table: string | null; section: number; info: Para; other?: true };

export class Docx {
  files: Record<string, Uint8Array>;
  main = "word/document.xml";
  private parts = new Map<string, Document>();
  private dirty = new Set<string>();
  styles = new Map<string, Style>();
  private base: string | null = null;
  private theme: { minor: string; major: string } = { minor: "", major: "" };
  private defaults: { p?: Element; r?: Element } = {};
  sections: Element[] = [];
  paras: P[] = [];
  rels: Rel[] = [];

  constructor(bytes: Uint8Array) {
    // Old .doc files and files with a password share the same container, which is no ZIP.
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new DocxProblem(hasName(bytes, "EncryptedPackage") ? "locked" : "old");
    try {
      let sum = 0, rest = 0;
      this.files = unzipSync(bytes, {
        filter: (f) => {
          if (/\.(?:xml|rels)$/i.test(f.name)) sum += f.originalSize;
          else rest += f.originalSize;
          if (sum > MAX_XML || rest > MAX_REST) throw new DocxProblem("broken");
          return true;
        },
      });
      const root = this.relsOf("").find((r) => /\/officeDocument$/.test(r.type));
      if (root) this.main = root.target;
      if (!this.files[this.main] || !kid(this.part(this.main)!.documentElement, "body")) throw new DocxProblem("broken");
    } catch (e) {
      throw e instanceof DocxProblem ? e : new DocxProblem("broken");
    }
    this.rels = this.relsOf(this.main);
    this.readStyles();
    this.readParas();
  }

  part(path: string): Document | null {
    const had = this.parts.get(path);
    if (had) return had;
    const f = this.files[path];
    if (!f) return null;
    const d = new DOMParser().parseFromString(strFromU8(f).replace(/^\uFEFF/, ""), "application/xml");
    if (d.getElementsByTagName("parsererror").length) throw new DocxProblem("broken");
    this.parts.set(path, d);
    return d;
  }
  private relsPath = (part: string) => (part ? part.replace(/([^/]*)$/, "_rels/$1.rels") : "_rels/.rels");
  relsOf(part: string): Rel[] {
    const d = this.part(this.relsPath(part));
    const dir = part.replace(/[^/]*$/, "");
    return d ? [...d.getElementsByTagNameNS(REL, "Relationship")].map((r) => {
      const t = r.getAttribute("Target") ?? "";
      const path = (t.startsWith("/") ? t.slice(1) : dir + t).split("/").reduce<string[]>((a, x) => (x === ".." ? a.slice(0, -1) : x === "." ? a : [...a, x]), []).join("/");
      return { id: r.getAttribute("Id") ?? "", type: r.getAttribute("Type") ?? "", target: path };
    }) : [];
  }
  private byType = (t: string) => this.rels.find((r) => r.type.endsWith(`/${t}`))?.target ?? "";
  get settings() {
    return this.part(this.byType("settings"));
  }
  touch(path: string) {
    this.dirty.add(path);
  }

  private readStyles() {
    const path = this.byType("styles");
    const d = path ? this.part(path) : null;
    const th = this.byType("theme") ? this.part(this.byType("theme")) : null;
    for (const k of ["minor", "major"] as const) {
      const f = th ? [...th.getElementsByTagName("*")].find((e) => e.localName === `${k}Font`) : undefined;
      this.theme[k] = [...(f?.children ?? [])].find((e) => e.localName === "latin")?.getAttribute("typeface") ?? "";
    }
    if (!d) return;
    const def = kid(d.documentElement, "docDefaults");
    this.defaults = { p: kid(kid(def, "pPrDefault"), "pPr"), r: kid(kid(def, "rPrDefault"), "rPr") };
    for (const el of kids(d.documentElement, "style")) {
      const s: Style = { id: val(el, "styleId") ?? "", name: (val(kid(el, "name")) ?? "").toLowerCase(), type: val(el, "type") ?? "paragraph", el, base: val(kid(el, "basedOn")) };
      this.styles.set(s.id, s);
      if (s.type === "paragraph" && /^(?:1|true|on)$/.test(val(el, "default") ?? "")) this.base = s.id;
    }
  }
  /** A style and everything it builds on, nearest first. */
  chain(id: string | null): Style[] {
    const out: Style[] = [];
    for (let s = id ? this.styles.get(id) : undefined; s && !out.includes(s); s = s.base ? this.styles.get(s.base) : undefined) out.push(s);
    return out;
  }
  styleId = (p: Element) => {
    const id = val(kid(kid(p, "pPr"), "pStyle"));
    return id && this.styles.has(id) ? id : this.base;
  };
  /** Paragraph properties, nearest first. */
  private pLayers(p: P): (Element | undefined)[] {
    return [kid(p.el, "pPr"), ...this.chain(this.styleId(p.el)).map((s) => kid(s.el, "pPr")), ...this.chain(p.table).map((s) => kid(s.el, "pPr")), this.defaults.p];
  }
  private rLayers(p: P, own: Element | undefined): (Element | undefined)[] {
    return [own, ...this.chain(val(kid(own, "rStyle"))).map((s) => kid(s.el, "rPr")), ...this.chain(this.styleId(p.el)).map((s) => kid(s.el, "rPr")), ...this.chain(p.table).map((s) => kid(s.el, "rPr")), this.defaults.r];
  }
  /** Properties of a run, or of the end of the paragraph, which is all an empty one has. */
  private own = (p: P, r?: DRun) => (r ? kid(r.el, "rPr") : kid(kid(p.el, "pPr"), "rPr"));
  font(p: P, r?: DRun, which: "ascii" | "hAnsi" = "ascii"): string {
    for (const l of this.rLayers(p, this.own(p, r))) {
      const f = kid(l, "rFonts");
      const th = val(f, `${which}Theme`);
      if (th) return this.theme[/^major/.test(th) ? "major" : "minor"] || "Times New Roman";
      const n = val(f, which);
      if (n) return n;
    }
    return "Times New Roman";
  }
  size(p: P, r?: DRun): number {
    for (const l of this.rLayers(p, this.own(p, r))) {
      const n = Number(val(kid(l, "sz")));
      if (n > 0) return n / 2;
    }
    return 10;
  }
  bold = (p: P, r: DRun) => {
    const l = this.rLayers(p, this.own(p, r)).find((x) => kid(x, "b"));
    return l ? on(kid(l, "b")) : false;
  };
  line(p: P): Line {
    let line: string | null = null, rule: string | null = null;
    for (const l of this.pLayers(p)) {
      const s = kid(l, "spacing");
      line ??= val(s, "line");
      rule ??= val(s, "lineRule");
    }
    const n = parseFloat(line ?? "240");
    return rule === "exact" || rule === "atLeast" ? { pt: n / 20 } : { times: n / 240 };
  }
  align(p: P): Para["align"] {
    for (const l of this.pLayers(p)) {
      const v = val(kid(l, "jc"));
      if (v) return /^(?:both|distribute)$/.test(v) ? "justify" : v === "center" ? "center" : /^(?:right|end)$/.test(v) ? "right" : "left";
    }
    return "left";
  }
  /** The nearest layer of a run that says anything about `name`. */
  mark = (p: P, r: DRun, name: string) => this.rLayers(p, this.own(p, r)).map((l) => kid(l, name)).find(Boolean);
  /** One number of a paragraph, for example how far its first line is moved in. Each layer may say only a part. */
  number(p: P, name: string, attr: string): number {
    for (const l of this.pLayers(p)) {
      const v = val(kid(l, name), attr);
      if (v !== null) return Number(v) || 0;
    }
    return 0;
  }
  first = (p: P, name: string) => this.pLayers(p).map((l) => kid(l, name)).find(Boolean);

  /** Formulas, pictures and notes have no letters, but a place in the text. */
  textOf(run: Element): string {
    if (run.localName !== "r") return HOLD;
    return kids(run).map((t) => (t.localName === "t" ? t.textContent ?? "" : t.localName === "tab" ? "\t" : t.localName === "br" ? "\n" : t.localName === "noBreakHyphen" ? "-" : /^(?:drawing|pict|object|sym|footnoteReference|endnoteReference)$/.test(t.localName) ? HOLD : "")).join("");
  }
  private runsOf(p: Element): DRun[] {
    const out: DRun[] = [];
    const walk = (el: Element) => {
      for (const c of el.children) {
        if (c.namespaceURI === W && c.localName === "r") {
          if (on(kid(kid(c, "rPr"), "vanish"))) continue;
          out.push({ el: c, text: this.textOf(c) });
        } else if (c.namespaceURI === W && !/^(?:del|moveFrom|pPr|p|tbl|txbxContent)$/.test(c.localName)) walk(c);
        else if (/^oMath/.test(c.localName)) out.push({ el: c, text: HOLD });
      }
    };
    walk(p);
    return out;
  }

  private readParas() {
    const doc = this.part(this.main)!;
    const body = kid(doc.documentElement, "body")!;
    type Raw = { el: Element; table: string | null; inTable: boolean; gallery: string };
    const raw: Raw[] = [];
    const walk = (el: Element, table: string | null, inTable: boolean, gallery: string) => {
      for (const c of el.children) {
        if (c.namespaceURI !== W) continue;
        if (c.localName === "p") raw.push({ el: c, table, inTable, gallery });
        else if (c.localName === "tbl") walk(c, val(kid(kid(c, "tblPr"), "tblStyle")) ?? null, true, gallery);
        else if (c.localName === "sdt") {
          const g = all(c, "docPartGallery")[0];
          const k = kid(c, "sdtContent");
          if (k) walk(k, table, inTable, val(g) || gallery);
        } else if (/^(?:tr|tc|sdtContent|customXml|ins|moveTo)$/.test(c.localName)) walk(c, table, inTable, gallery);
      }
    };
    walk(body, null, false, "");
    this.sections = [];
    const out: (P & { gallery: string; inTable: boolean; breaks: boolean; starts: boolean })[] = [];
    for (const x of raw) {
      const runs = this.runsOf(x.el);
      const p = { el: x.el, part: this.main, runs, table: x.table, section: this.sections.length, gallery: x.gallery, inTable: x.inTable, info: { kind: "body", text: words(runs), where: "", runs: [], line: null, align: null } as Para, breaks: false, starts: false };
      const sect = kid(kid(x.el, "pPr"), "sectPr");
      p.breaks = !!sect || all(x.el, "br").some((b) => val(b, "type") === "page");
      p.starts = on(this.first(p, "pageBreakBefore"));
      if (sect) this.sections.push(sect);
      out.push(p);
    }
    const last = kid(body, "sectPr");
    if (last) this.sections.push(last);
    if (!this.sections.length) this.sections.push(ensure(body, "sectPr"));
    for (const p of out) p.section = Math.min(p.section, this.sections.length - 1);

    // First what the styles say, then what only the look says.
    for (const p of out) {
      const names = this.chain(this.styleId(p.el)).map((s) => s.name);
      const has = (re: RegExp) => names.some((n) => re.test(n));
      const lvl = val(this.first(p, "outlineLvl"));
      const named = names.map((n) => /^(?:heading|überschrift) (\d)$/.exec(n)?.[1]).find(Boolean);
      const level = named ? Number(named) : lvl !== null && Number(lvl) < 9 ? Number(lvl) + 1 : 0;
      p.info.kind = p.inTable ? "table" : /table of contents/i.test(p.gallery) || has(/^(?:toc|verzeichnis) \d$|^(?:toc heading|inhaltsverzeichnisüberschrift|table of figures|abbildungsverzeichnis)$/) || all(p.el, "instrText").some((i) => /^\s*TOC\b/.test(i.textContent ?? "")) ? "toc"
        : /cover pages/i.test(p.gallery) ? "cover" : level && p.info.text.trim() ? "heading" : has(/^(?:title|subtitle|titel|untertitel)$/) ? "title" : has(/^(?:caption|beschriftung)$/) ? "caption" : has(/^(?:bibliography|literaturverzeichnis)$/) ? "references" : has(/quote|zitat/) ? "quote" : has(/^(?:html preformatted|plain text|code|source code)/) ? "code" : "body";
      if (p.info.kind === "heading") p.info.level = level;
      if (p.info.kind !== "body") continue;
      const ind = this.first(p, "ind");
      const left = Number(val(ind, "left") ?? val(ind, "start") ?? 0), hang = Number(val(ind, "hanging") ?? 0);
      const num = this.first(p, "numPr");
      if (num && val(kid(num, "numId")) !== "0") p.info.kind = "list";
      else if (left - hang >= 280) p.info.kind = "quote";
      if (/^\s*(?:Abb(?:ildung|\.)|Tab(?:elle|\.)|Fig(?:ure|\.)|Table|Quelle|Source)\s*[\d:]/.test(p.info.text) && p.info.text.length < 300
        // "Tabelle 2 enthält …" is a sentence of the text.
        && !(/^\s*\S+\s*[\d.\-–]+\s+\p{Ll}/u.test(p.info.text) && /[.!?]\s*$/.test(p.info.text))) p.info.kind = "caption";
    }
    this.coverPage(out);
    const text = out.filter((p) => p.info.kind === "body" && p.info.text.trim());
    const chars = (ps: typeof out, f: (p: P, r: DRun) => boolean) => ps.reduce((n, p) => n + p.runs.reduce((k, r) => k + (f(p, r) ? r.text.length : 0), 0), 0);
    const total = chars(text, () => true);
    const monoBody = chars(text, (p, r) => MONO.test(this.font(p, r))) > total / 2;
    const count = new Map<number, number>();
    for (const p of text) for (const r of p.runs) count.set(this.size(p, r), (count.get(this.size(p, r)) ?? 0) + r.text.length);
    const usual = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
    let where = "", refs = 0;
    for (const p of out) {
      const t = p.info.text.trim();
      const runs = p.runs.filter((r) => r.text.replace(/[\s\ufffc]/g, ""));
      if (p.info.kind === "body" && t && t.length < 100 && !/[.:;,!?]$/.test(t) && /\p{L}{3}/u.test(t) && runs.every((r) => this.bold(p, r) || this.size(p, r) > usual)) Object.assign(p.info, { kind: "heading", level: 0 });
      if (p.info.kind === "body" && t && !monoBody && runs.every((r) => MONO.test(this.font(p, r)))) p.info.kind = "code";
      if (p.info.kind === "heading") {
        const lv = p.info.level || 1;
        if (!refs || lv <= refs) refs = isReferences(t) ? lv : 0;
        where = t;
      } else if (refs && /^(?:body|quote|list)$/.test(p.info.kind)) p.info.kind = "references";
      p.info.where = where;
    }
    this.paras = out;
    const foot = (type: "footnotes" | "endnotes", note: string) => {
      const path = this.byType(type), d = path ? this.part(path) : null;
      for (const n of d ? all(d, note) : []) if (!val(n, "type") || val(n, "type") === "normal")
        for (const el of kids(n, "p")) {
          const runs = this.runsOf(el);
          this.paras.push({ el, part: path, runs, table: null, section: 0, info: { kind: "foot", text: words(runs), where: "", runs: [], line: null, align: null } });
        }
    };
    foot("footnotes", "footnote");
    foot("endnotes", "endnote");
    // Headers, footers and text boxes share styles with the text.
    const seen = new Set(this.paras.map((p) => p.el));
    const more = [this.main, ...this.rels.filter((r) => /\/(?:header|footer|comments)$/.test(r.type)).map((r) => r.target)];
    for (const path of new Set(more)) {
      const d = this.part(path);
      for (const el of d ? all(d, "p") : []) if (!seen.has(el)) this.paras.push({ el, part: path, runs: this.runsOf(el), table: null, section: 0, other: true, info: { kind: "cover", text: "", where: "", runs: [], line: null, align: null } });
    }
    this.measure(monoBody);
  }

  /** The first page, if it ends before the text begins and holds no more than a title page would. */
  private coverPage(ps: (P & { breaks: boolean; starts: boolean })[]) {
    const first = ps.findIndex((p) => p.info.kind === "heading" || p.info.kind === "toc");
    const upto = first < 0 ? ps.length : first + 1;
    const cut = ps.slice(0, upto).findIndex((p, i) => p.breaks || (i > 0 && p.starts));
    if (cut < 0) return;
    const n = ps[cut].starts && cut > 0 ? cut : cut + 1;
    const page = ps.slice(0, n);
    if (page.some((p) => p.info.kind === "heading" || p.info.kind === "toc") || n === ps.length || page.reduce((s, p) => s + p.info.text.length, 0) > 1500) return;
    for (const p of page) p.info.kind = "cover";
  }

  /** Reads the look of every paragraph again, also after a change. */
  measure(monoBody = this.monoBody) {
    this.monoBody = monoBody;
    for (const p of this.paras) {
      const runs = new Map<string, Run>();
      const add = (font: string, size: number, n: number) => {
        const k = `${font}|${size}`;
        runs.set(k, { font, size, n: (runs.get(k)?.n ?? 0) + n });
      };
      for (const r of p.runs) {
        const n = r.text.replace(/[\s\ufffc]/g, "").length;
        if (!n || this.exempt(p, r)) continue;
        const f = this.font(p, r), size = this.size(p, r);
        // Umlauts can have a font of their own.
        const uml = r.text.replace(/[^\u00a0-\u024f]/g, "").length;
        const g = uml ? this.font(p, r, "hAnsi") : f;
        if (g !== f) add(g, size, uml);
        add(f, size, n - (g !== f ? uml : 0));
      }
      p.info.runs = [...runs.values()].filter((r) => r.n > 0);
      p.info.line = this.line(p);
      p.info.align = this.align(p);
    }
  }
  private monoBody = false;
  /** Symbols, and code within the text, keep their font. */
  exempt = (p: P, r: DRun) => {
    if (r.el.localName !== "r") return true;
    const f = this.font(p, r);
    return SYMBOLS.test(f) || (!this.monoBody && MONO.test(f));
  };

  /** The section most of the text is in. Its page numbers count, not those of the title page. */
  mainSection(): number {
    const n = this.sections.map(() => 0);
    for (const p of this.paras) if (!p.other && /^(?:body|list|quote)$/.test(p.info.kind)) n[p.section] += p.info.text.length;
    return Math.max(0, n.indexOf(Math.max(...n)));
  }
  /** Header or footer that applies to a section; a section without one uses that of the section before. */
  margin(section: number, kind: "header" | "footer", type = "default"): string | null {
    for (let i = section; i >= 0; i--) {
      const ref = kids(this.sections[i], `${kind}Reference`).find((r) => (val(r, "type") ?? "default") === type);
      if (ref) return this.rels.find((r) => r.id === ref.getAttributeNS(R, "id"))?.target ?? null;
    }
    return null;
  }
  /** The paragraph with the page number in it. */
  numberIn(path: string | null): Element | null {
    const d = path ? this.part(path) : null;
    if (!d) return null;
    const hit = [...all(d, "instrText").filter((e) => /^\s*PAGE\b/i.test(e.textContent ?? "")), ...all(d, "fldSimple").filter((e) => /^\s*PAGE\b/i.test(val(e, "instr") ?? "")), ...all(d, "pgNum")][0];
    let el: Element | null = hit ?? null;
    while (el && !(el.localName === "p" && el.namespaceURI === W)) el = el.parentElement;
    return el;
  }
  numbers(): Numbers {
    const s = this.mainSection();
    for (const k of ["footer", "header"] as const) {
      const path = this.margin(s, k);
      const el = this.numberIn(path);
      if (el) return { there: true, at: this.place(el) };
    }
    return { there: false, at: null };
  }
  /** Where the number stands. Text boxes and tables do not say it, so neither do we. */
  private place(el: Element): Numbers["at"] {
    for (let x = el.parentElement; x; x = x.parentElement) if (/^(?:tc|txbxContent)$/.test(x.localName)) return null;
    const frame = val(kid(kid(el, "pPr"), "framePr"), "xAlign");
    if (frame) return /center|right|left/.test(frame) ? (frame as "center" | "right" | "left") : null;
    const p = this.paras.find((x) => x.el === el);
    if (!p) return null;
    let tabs = 0;
    for (const e of all(el, "*")) {
      if ((e.localName === "instrText" && /^\s*PAGE\b/i.test(e.textContent ?? "")) || e.localName === "fldSimple") break;
      if (e.localName === "ptab") return /center|right/.test(val(e, "alignment") ?? "") ? (val(e, "alignment") as "center" | "right") : null;
      if (e.localName === "tab" && e.parentElement?.localName === "r") tabs++;
    }
    if (!tabs) return p.info.align === "justify" ? "left" : p.info.align;
    const stop = kids(this.first(p, "tabs") ?? el, "tab").filter((t) => val(t) !== "clear").sort((a, b) => Number(val(a, "pos")) - Number(val(b, "pos")))[tabs - 1];
    const v = val(stop);
    return v === "center" || v === "right" ? v : null;
  }

  pages(): Page[] {
    const cm = (n: string | null, or = 0) => Math.abs(Number(n ?? or) || 0) / CM;
    const top = on(kid(this.settings?.documentElement, "gutterAtTop"));
    return this.sections.map((s) => {
      const z = kid(s, "pgSz"), m = kid(s, "pgMar"), g = cm(val(m, "gutter"));
      return { w: cm(val(z, "w"), 12240), h: cm(val(z, "h"), 15840), top: cm(val(m, "top"), 1440) + (top ? g : 0), bottom: cm(val(m, "bottom"), 1440), left: cm(val(m, "left"), 1440) + (top ? 0 : g), right: cm(val(m, "right"), 1440) };
    });
  }
  model(): Model {
    const app = this.relsOf("").find((r) => /\/extended-properties$/.test(r.type));
    const count = app ? Number([...(this.part(app.target)?.documentElement.children ?? [])].find((e) => e.localName === "Pages")?.textContent) : 0;
    return { from: "docx", paras: this.paras.filter((p) => !p.other).map((p) => p.info), pages: this.pages(), numbers: this.numbers(), hyphen: on(kid(this.settings?.documentElement, "autoHyphenation")), count: count || null };
  }

  /** Add a part with its entry in the list of types and in the relations of the document. */
  addPart(name: string, xml: string, type: string, rel: string): string {
    const dir = this.main.replace(/[^/]*$/, "");
    let i = 1;
    while (this.files[`${dir}${name}${i}.xml`]) i++;
    const path = `${dir}${name}${i}.xml`;
    this.files[path] = strToU8(xml);
    const types = this.part("[Content_Types].xml")!;
    const o = types.createElementNS(TYPES, "Override");
    o.setAttribute("PartName", `/${path}`);
    o.setAttribute("ContentType", type);
    types.documentElement.append(o);
    this.touch("[Content_Types].xml");
    const rp = this.relsPath(this.main);
    if (!this.files[rp]) this.files[rp] = strToU8(`<Relationships xmlns="${REL}"/>`);
    const rels = this.part(rp)!;
    let id = 1;
    while (this.rels.some((r) => r.id === `rIdPl${id}`)) id++;
    const e = rels.createElementNS(REL, "Relationship");
    e.setAttribute("Id", `rIdPl${id}`);
    e.setAttribute("Type", `${R}/${rel}`);
    e.setAttribute("Target", `${name}${i}.xml`);
    rels.documentElement.append(e);
    this.touch(rp);
    this.rels.push({ id: `rIdPl${id}`, type: `${R}/${rel}`, target: path });
    return `rIdPl${id}`;
  }

  save(): Uint8Array {
    const out: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};
    const names = Object.keys(this.files);
    // Word expects the list of types first.
    for (const n of ["[Content_Types].xml", ...names.filter((x) => x !== "[Content_Types].xml")]) {
      const d = this.dirty.has(n) ? this.parts.get(n) : undefined;
      const data = d ? strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${new XMLSerializer().serializeToString(d.documentElement)}`) : this.files[n];
      out[n] = /\.(?:png|jpe?g|gif|webp|mp4)$/i.test(n) ? [data, { level: 0 }] : data;
    }
    return zipSync(out);
  }
}

/** Names in the old container are written with two bytes per letter. */
function hasName(bytes: Uint8Array, name: string) {
  const want = [...name].flatMap((c) => [c.charCodeAt(0), 0]);
  const max = Math.min(bytes.length, 4 * 1024 * 1024) - want.length;
  for (let i = 512; i < max; i += 2) if (bytes[i] === want[0] && want.every((b, k) => bytes[i + k] === b)) return true;
  return false;
}

export const xml = { W, R, CM, kid, kids, val, put, drop, on, all, ensure };
export type { Kind, DRun };
