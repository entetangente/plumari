/**
 * Puts a Word file right, rule by rule. Where a style can be changed without touching anything else,
 * the style is changed, so the file stays easy to work on. Otherwise only the paragraphs concerned.
 */
import { ABOUT, centred, chosen, lineFits, sizeFits } from "./check";
import { Docx, xml, type DRun, type P } from "./docx";
import { sameFont } from "./model";
import { num, range, type RuleId, type Rules } from "./rules";
import { fixQuotes, fixSpaces } from "./typing";

const { W, R, CM, kid, kids, val, put, drop, on, all, ensure } = xml;

/** One property: does it fit, what does it look like now, and how to set or drop it in pPr or rPr. */
type Prop = { where: "pPr" | "rPr"; fits: (p: P, r?: DRun) => boolean; now: (p: P, r?: DRun) => string; set: (props: Element) => void; clear: (props: Element) => void };

export function fix(d: Docx, rules: Rules, ids: RuleId[]) {
  const want = new Set(ids);
  const model = d.model();
  const of = (kinds: string[], more: (p: P) => boolean = () => true) => d.paras.filter((p) => !p.other && kinds.includes(p.info.kind) && more(p));

  const font = (name: string): Prop => ({
    where: "rPr",
    fits: (p, r) => sameFont(d.font(p, r), name) && sameFont(d.font(p, r, "hAnsi"), name),
    now: (p, r) => `${d.font(p, r)}|${d.font(p, r, "hAnsi")}`,
    set: (x) => {
      const f = ensure(x, "rFonts");
      for (const k of ["asciiTheme", "hAnsiTheme", "cstheme"]) drop(f, k);
      for (const k of ["ascii", "hAnsi", "cs"]) put(f, k, name);
    },
    clear: (x) => {
      const f = kid(x, "rFonts");
      for (const k of ["asciiTheme", "hAnsiTheme", "cstheme", "ascii", "hAnsi", "cs"]) if (f) drop(f, k);
      if (f && !f.attributes.length) f.remove();
    },
  });
  const size = (s: string): Prop => {
    const [lo, hi] = range(s)!;
    const half = String(Math.round((hi === Infinity ? lo : hi) * 2));
    return {
      where: "rPr", fits: (p, r) => sizeFits(d.size(p, r), s), now: (p, r) => String(d.size(p, r)),
      set: (x) => { put(ensure(x, "sz"), "val", half); put(ensure(x, "szCs"), "val", half); },
      clear: (x) => { kid(x, "sz")?.remove(); kid(x, "szCs")?.remove(); },
    };
  };
  const line = (n: number, least = n): Prop => ({
    where: "pPr", fits: (p) => lineFits(d.line(p), least, false, n), now: (p) => JSON.stringify(d.line(p)),
    set: (x) => { const s = ensure(x, "spacing"); put(s, "line", String(Math.round(n * 240))); put(s, "lineRule", "auto"); },
    clear: (x) => { const s = kid(x, "spacing"); if (s) { drop(s, "line"); drop(s, "lineRule"); if (!s.attributes.length) s.remove(); } },
  });
  const align = (a: "justify" | "left"): Prop => ({
    where: "pPr", fits: (p) => d.align(p) === a, now: (p) => String(d.align(p)),
    set: (x) => put(ensure(x, "jc"), "val", a === "justify" ? "both" : "left"),
    clear: (x) => kid(x, "jc")?.remove(),
  });

  /** Pieces of a paragraph a property speaks of. The end of the paragraph counts, new text starts from it. */
  const pieces = (p: P, prop: Prop): (DRun | undefined)[] => (prop.where === "pPr" ? [undefined] : [...p.runs.filter((r) => !d.exempt(p, r)), undefined]);
  const state = (p: P, prop: Prop) => (prop.where === "pPr" ? prop.now(p) : [...p.runs, undefined].map((r) => prop.now(p, r)).join());
  const apply = (targets: P[], prop: Prop) => {
    const wrong = (p: P) => pieces(p, prop).some((r) => !prop.fits(p, r));
    let bad = targets.filter(wrong);
    if (!bad.length) return;
    const mine = new Set(targets);
    const others = d.paras.filter((p) => !mine.has(p));
    const before = others.map((p) => state(p, prop));
    const styles = d.styles.size ? d.part(d.rels.find((r) => r.type.endsWith("/styles"))!.target)! : null;
    for (const id of new Set(bad.map((p) => d.styleId(p.el)))) {
      const st = id ? d.styles.get(id) : undefined;
      if (!st || !styles) continue;
      const old = kid(st.el, prop.where), copy = old?.cloneNode(true) as Element | undefined;
      prop.set(ensure(st.el, prop.where));
      if (others.some((p, i) => state(p, prop) !== before[i])) {
        // Something else would change with it: take it back.
        const now = kid(st.el, prop.where)!;
        if (copy) now.replaceWith(copy);
        else now.remove();
      } else d.touch(d.rels.find((r) => r.type.endsWith("/styles"))!.target);
    }
    bad = targets.filter(wrong);
    for (const p of bad) {
      d.touch(p.part);
      for (const r of pieces(p, prop)) {
        if (prop.fits(p, r)) continue;
        const holder = () => (prop.where === "pPr" ? ensure(p.el, "pPr") : r ? ensure(r.el, "rPr") : ensure(ensure(p.el, "pPr"), "rPr"));
        prop.clear(holder());
        if (!prop.fits(p, r)) prop.set(holder());
      }
    }
  };

  if (want.has("fonts") && rules.fonts?.length) {
    const f = chosen(model, rules.fonts.filter((x) => x.name.trim() || range(x.size)));
    if (f?.name.trim()) apply(of(ABOUT.font), font(f.name.trim()));
    if (f && range(f.size)) apply(of(ABOUT.size), size(f.size));
  }
  if (want.has("headings") && rules.headings)
    for (const l of [1, 2, 3] as const) {
      const s = rules.headings[`h${l}`];
      if (range(s)) apply(of(["heading"], (p) => p.info.level === l), size(s));
    }
  // Between 1.2 and 1.5 everything is fine, so a paragraph within that stays as it is.
  const n = range(rules.line);
  if (want.has("line") && n) apply(of(ABOUT.line), line(n[1] === Infinity ? n[0] : n[1], n[0]));
  if (want.has("align") && rules.align) {
    // Empty paragraphs may hold a picture or a formula, their place stays.
    apply(of(ABOUT.align, (p) => !!p.info.text.trim() && !centred(p.info)), align(rules.align));
    if (rules.align === "justify" && d.paras.some((p) => p.info.kind === "body" && p.info.text.includes("\n"))) keepShortLines(d);
  }
  for (const k of ["foot", "quote"] as const) {
    const r = rules[k];
    if (!want.has(k) || !r) continue;
    if (range(r.size)) apply(of([k]), size(r.size));
    if (num(r.line)) apply(of([k]), line(num(r.line)!));
  }
  if (want.has("hyphen")) {
    const s = settings(d);
    const h = ensure(s, "autoHyphenation");
    drop(h, "val");
  }
  if (want.has("margins") && rules.margins) {
    const pages = d.pages();
    d.sections.forEach((s, i) => {
      if (pages[i].w > pages[i].h) return;
      const m = kid(s, "pgMar") ?? ensure(s, "pgMar");
      const least = rules.margins!.least;
      for (const k of ["top", "bottom", "left", "right"] as const) {
        const cm = num(rules.margins![k]);
        if (!val(m, k)) put(m, k, String(Math.round(pages[i][k] * CM)));
        if (!cm || Math.abs(pages[i][k] - cm) < 0.06 || (least && pages[i][k] > cm)) continue;
        put(m, k, String(Math.round(cm * CM)));
        if (k === (on(kid(d.settings?.documentElement, "gutterAtTop")) ? "top" : "left")) put(m, "gutter", "0");
      }
      for (const [k, v] of [["header", "708"], ["footer", "708"], ["gutter", "0"]]) if (!val(m, k)) put(m, k, v);
      d.touch(d.main);
    });
  }
  if (want.has("paper") && rules.paper) {
    const [w, h] = rules.paper === "a4" ? [11906, 16838] : [12240, 15840];
    for (const s of d.sections) {
      const z = ensure(s, "pgSz");
      const wide = val(z, "orient") === "landscape" || Number(val(z, "w")) > Number(val(z, "h"));
      put(z, "w", String(wide ? h : w));
      put(z, "h", String(wide ? w : h));
      d.touch(d.main);
    }
  }
  if (want.has("pageNumbers") && rules.pageNumbers) numberPages(d, rules.pageNumbers);
  for (const [id, change] of [["quotes", (s: string) => fixQuotes(s, rules.quotes ?? "de")], ["spaces", fixSpaces]] as const)
    if (want.has(id)) for (const p of of(ABOUT.typing)) retype(d, p, change);
  d.measure();
}

/** Lets a change of the text take effect in the pieces it is stored in. */
function retype(d: Docx, p: P, change: (s: string) => string) {
  const src = p.info.text, out = change(src);
  if (src === out) return;
  // Both corrections keep the order: a character stays, is replaced by one, or a space goes.
  const marks: string[] = [];
  let j = 0;
  for (let i = 0; i < src.length; i++) {
    const gone = src[i] === " " && src[i + 1] === " " && out[j] === " " && out[j + 1] !== " ";
    marks.push(gone ? "" : out[j++]);
  }
  if (j !== out.length) return;
  let at = 0;
  for (const r of p.runs) {
    const end = at + r.text.length;
    for (const t of r.el.localName === "r" ? kids(r.el) : []) {
      if (t.localName === "t") {
        const n = (t.textContent ?? "").length;
        const s = marks.slice(at, at + n).join("");
        if (s !== t.textContent) {
          t.textContent = s;
          t.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
        }
        at += n;
      } else at += /^(?:tab|br|noBreakHyphen|drawing|pict|object|sym|footnoteReference|endnoteReference)$/.test(t.localName) ? 1 : 0;
    }
    at = end;
  }
  p.info.text = out;
  for (const r of p.runs) r.text = d.textOf(r.el);
  d.touch(p.part);
}

/**
 * Puts other words into a paragraph. A new word takes the look of the first letter it replaces. Whatever
 * would run over something that is no text (a picture, a note, a tab) stays as it is; says what was done.
 */
export function rewrite(d: Docx, p: P, edits: { from: number; to: number; put: string }[]): boolean[] {
  // Every character of the paragraph with the piece of text it is stored in.
  const at: ({ t: Element; i: number } | null)[] = [];
  for (const r of p.runs) for (const t of r.el.localName === "r" ? kids(r.el) : [null]) {
    if (!t) at.push(null);
    else if (t.localName === "t") [...Array((t.textContent ?? "").length).keys()].forEach((i) => at.push({ t, i }));
    else if (/^(?:tab|br|noBreakHyphen|drawing|pict|object|sym|footnoteReference|endnoteReference)$/.test(t.localName)) at.push(null);
  }
  if (at.length !== p.runs.reduce((n, r) => n + r.text.length, 0)) return edits.map(() => false);
  const parts = new Map<Element, string[]>();
  const of = (t: Element) => parts.get(t) ?? parts.set(t, (t.textContent ?? "").split("")).get(t)!;
  const done = edits.map((e) => {
    // Between two characters the new one joins the first.
    const spots = e.from === e.to ? [at[e.from - 1]] : at.slice(e.from, e.to);
    if (!spots.length || spots.some((x) => !x)) return false;
    spots.forEach((x, k) => { of(x!.t)[x!.i] = e.from === e.to ? of(x!.t)[x!.i] + e.put : k ? "" : e.put; });
    return true;
  });
  if (!done.includes(true)) return done;
  for (const [t, s] of parts) {
    t.textContent = s.join("");
    t.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
  }
  for (const r of p.runs) r.text = d.textOf(r.el);
  p.info.text = p.runs.map((r) => r.text).join("");
  d.touch(p.part);
  return done;
}

function settings(d: Docx): Element {
  if (!d.settings) d.addPart("settings", `<w:settings xmlns:w="${W}"/>`, "application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml", "settings");
  d.touch(d.rels.find((r) => r.type.endsWith("/settings"))!.target);
  return d.settings!.documentElement;
}

/** Without this, Word stretches every line that ends with a manual break across the page. */
function keepShortLines(d: Docx) {
  const s = settings(d);
  let c = kid(s, "compat");
  if (!c) {
    c = s.ownerDocument.createElementNS(W, "w:compat");
    const after = "docVars rsids mathPr attachedSchema themeFontLang clrSchemeMapping doNotIncludeSubdocsInStats doNotAutoCompressPictures forceUpgrade captions readModeInkLockDown smartTagType schemaLibrary shapeDefaults doNotEmbedSmartTags decimalSymbol listSeparator docId chartTrackingRefBased".split(" ");
    s.insertBefore(c, [...s.children].find((x) => after.includes(x.localName)) ?? null);
  }
  if (kid(c, "doNotExpandShiftReturn")) return;
  const first = "useSingleBorderforContiguousCells wpJustification noTabHangInd noLeading spaceForUL noColumnBalance balanceSingleByteDoubleByteWidth noExtraLineSpacing doNotLeaveBackslashAlone ulTrailSpace".split(" ");
  c.insertBefore(s.ownerDocument.createElementNS(W, "w:doNotExpandShiftReturn"), [...c.children].find((x) => !first.includes(x.localName)) ?? null);
}

function numberPages(d: Docx, at: "any" | "center" | "right") {
  const jc = at === "right" ? "right" : "center";
  const now = d.numbers();
  if (now.there) {
    if (at === "any" || now.at === at || now.at === null) return;
    const s = d.mainSection();
    for (const k of ["footer", "header"] as const) {
      const path = d.margin(s, k);
      const p = d.numberIn(path);
      if (!p) continue;
      const ppr = ensure(p, "pPr");
      const frame = kid(ppr, "framePr");
      if (frame) put(frame, "xAlign", jc);
      else if (!all(p, "tab").some((t) => t.parentElement?.localName === "r")) put(ensure(ppr, "jc"), "val", jc);
      else return; // a line with tabs holds more than the number
      d.touch(path!);
      return;
    }
    return;
  }
  const num = `<w:p xmlns:w="${W}"><w:pPr><w:jc w:val="${jc}"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>`;
  const i = d.mainSection();
  const old = d.margin(i, "footer");
  const doc = old ? d.part(old) : null;
  if (doc) {
    const p = doc.importNode(new DOMParser().parseFromString(num, "application/xml").documentElement, true);
    // An empty footer line becomes the page number instead of pushing it down.
    const last = kids(doc.documentElement, "p").at(-1);
    if (last && !last.textContent?.trim() && !all(last, "drawing").length && !all(last, "pict").length) last.replaceWith(p);
    else doc.documentElement.append(p);
    d.touch(old!);
  } else {
    const id = d.addPart("footerPl", `<w:ftr xmlns:w="${W}">${num}</w:ftr>`, "application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml", "footer");
    const s = d.sections[i];
    const ref = s.ownerDocument.createElementNS(W, "w:footerReference");
    ref.setAttributeNS(W, "w:type", "default");
    ref.setAttributeNS(R, "r:id", id);
    s.insertBefore(ref, [...s.children].find((c) => c.localName !== "headerReference" && c.localName !== "footerReference") ?? null);
    // Pages that count odd and even apart need the number on both.
    if (on(kid(d.settings?.documentElement, "evenAndOddHeaders")) && !d.margin(i, "footer", "even")) {
      const even = ref.cloneNode() as Element;
      even.setAttributeNS(W, "w:type", "even");
      ref.after(even);
    }
    d.touch(d.main);
  }
  // The title page stays without a number.
  const cover = d.paras.some((p) => p.info.kind === "cover" && !p.other && p.section === i);
  if (cover && !d.margin(i, "header") && !kid(d.sections[i], "titlePg")) {
    ensure(d.sections[i], "titlePg");
    d.touch(d.main);
  }
}
