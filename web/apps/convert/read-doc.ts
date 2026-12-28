import { strFromU8, unzipSync, type Unzipped } from "fflate";
import { fromMarkdown, square } from "@/apps/table/lib";
import { markdown } from "@/apps/write/text";
import { fileText } from "@/lib/utils";
import { count, join, picture, titleOf, trim, type Block, type Doc, type Note, type Run } from "./doc";
import { bareName, ConvertError } from "./formats";
import { readRtf } from "./rtf";

const xml = (b: Uint8Array | undefined) => (b ? new DOMParser().parseFromString(strFromU8(b), "application/xml") : null);
const all = (n: Document | Element | null | undefined, tag: string) => [...(n?.getElementsByTagNameNS("*", tag) ?? [])];
const kids = (n: Element | null | undefined) => (n ? [...n.children] : []);
const kid = (n: Element | null | undefined, tag: string) => kids(n).find((x) => x.localName === tag);
/** Attributes carry a prefix in some files and none in others. */
const at = (n: Element | null | undefined, name: string) => (n ? ([...n.attributes].find((a) => a.localName === name)?.value ?? "") : "");

export async function unzip(blob: Blob): Promise<Unzipped> {
  const b = new Uint8Array(await blob.arrayBuffer());
  // Word files with a password are no ZIP, but an old container.
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new ConvertError("locked");
  try {
    // A few kilobytes can unpack to gigabytes.
    let sum = 0;
    return unzipSync(b, { filter: (f) => { if ((sum += f.originalSize) > 800_000_000) throw new ConvertError("large"); return true; } });
  } catch (e) {
    throw e instanceof ConvertError ? e : new ConvertError("read");
  }
}

/* ---------- Word ---------- */
function docx(files: Unzipped, name: string): Doc {
  const doc = xml(files["word/document.xml"]);
  const body = all(doc, "body")[0];
  if (!body) throw new ConvertError("read");
  const notes = new Set<Note>();
  const rels = new Map(all(xml(files["word/_rels/document.xml.rels"]), "Relationship").map((r) => [at(r, "Id"), { to: at(r, "Target"), out: at(r, "TargetMode") === "External" }]));
  const styles = new Map(all(xml(files["word/styles.xml"]), "style").map((s) => [at(s, "styleId"), s]));
  const numbering = xml(files["word/numbering.xml"]);
  const abstract = new Map(all(numbering, "abstractNum").map((n) => [at(n, "abstractNumId"), n]));
  const nums = new Map(all(numbering, "num").map((n) => [at(n, "numId"), n]));
  const val = (n: Element | undefined) => at(n, "val");
  const on = (p: Element | undefined, tag: string) => { const e = kid(p, tag); return e ? !/^(0|false|none|off)$/.test(val(e)) : undefined; };
  /** Settings of a style and of those it is based on, nearest first. */
  const chain = (id: string) => { const out: Element[] = []; for (let s = styles.get(id), i = 0; s && i < 12; s = styles.get(val(kid(s, "basedOn"))), i++) out.push(s); return out; };
  const level = (id: string, pPr: Element | undefined) => {
    const own = val(kid(pPr, "outlineLvl"));
    if (own && +own < 9) return +own + 1;
    for (const s of chain(id)) {
      const o = val(kid(kid(s, "pPr"), "outlineLvl"));
      if (o) return +o < 9 ? +o + 1 : 0;
      const n = val(kid(s, "name")), h = /^heading (\d)$/i.exec(n);
      if (h) return +h[1];
      if (/^title$/i.test(n)) return 1;
    }
    return 0;
  };
  const styled = (id: string, tag: string) => { for (const s of chain(id)) { const o = on(kid(s, "rPr"), tag); if (o !== undefined) return o; } return undefined; };
  const counters = new Map<string, number[]>();
  const list = (pPr: Element | undefined, id: string) => {
    let n = kid(pPr, "numPr");
    for (const s of n ? [] : chain(id)) if ((n = kid(kid(s, "pPr"), "numPr"))) break;
    const numId = val(kid(n, "numId"));
    if (!n || !numId || numId === "0") return null;
    const depth = +val(kid(n, "ilvl")) || 0, num = nums.get(numId);
    const a = abstract.get(val(kid(num, "abstractNumId")));
    const lvl = (x: Element | undefined) => kids(x).find((l) => l.localName === "lvl" && +at(l, "ilvl") === depth);
    const over = kids(num).find((l) => l.localName === "lvlOverride" && +at(l, "ilvl") === depth);
    const l = lvl(over) ?? lvl(a);
    const fmt = val(kid(l, "numFmt")) || "bullet";
    if (fmt === "none") return null;
    const c = counters.get(numId) ?? [];
    counters.set(numId, c);
    c.length = depth + 1;
    c[depth] = c[depth] ? c[depth] + 1 : +val(kid(over, "startOverride")) || +val(kid(l, "start")) || 1;
    return { depth, ordered: fmt !== "bullet", n: c[depth] };
  };

  const feet: string[] = [];
  type Out = { runs: Run[]; blocks: Block[] };
  const inline = (n: Element, base: Omit<Run, "s">, out: Out) => {
    for (const x of kids(n)) {
      if (/^(del|moveFrom|instrText|delText|rPr|pPr|Fallback|commentReference)$/.test(x.localName)) continue;
      if (x.localName === "r") {
        const p = kid(x, "rPr"), id = val(kid(p, "rStyle"));
        const is = (tag: string) => on(p, tag) ?? (id ? styled(id, tag) : undefined);
        const v = val(kid(p, "vertAlign"));
        if (on(p, "vanish")) continue;
        const f: Omit<Run, "s"> = { ...base, ...(is("b") !== undefined ? { b: is("b") || undefined } : {}), ...(is("i") !== undefined ? { i: is("i") || undefined } : {}), ...(!base.href && is("u") ? { u: true } : {}), ...(is("strike") ? { x: true } : {}), ...(v === "superscript" ? { v: "sup" } : v === "subscript" ? { v: "sub" } : {}) } as Omit<Run, "s">;
        inline(x, f, out);
      } else if (x.localName === "t") out.runs.push({ s: x.textContent ?? "", ...base });
      else if (x.localName === "tab") out.runs.push({ s: "\t", ...base });
      else if (x.localName === "noBreakHyphen") out.runs.push({ s: "\u2011", ...base });
      else if (x.localName === "cr" || (x.localName === "br" && at(x, "type") !== "page")) out.runs.push({ s: "\n", ...base });
      else if (x.localName === "br") out.blocks.push({ t: "page" });
      else if (x.localName === "hyperlink") {
        const to = rels.get(at(x, "id"));
        inline(x, to?.out && /^(https?:|mailto:)/i.test(to.to) ? { ...base, href: to.to } : base, out);
      } else if (x.localName === "footnoteReference" || x.localName === "endnoteReference") {
        const part = x.localName === "footnoteReference" ? "footnote" : "endnote";
        feet.push(`${part}:${at(x, "id")}`);
        out.runs.push({ s: String(feet.length), v: "sup" });
      } else if (x.localName === "oMath") {
        notes.add("formulas");
        out.runs.push({ s: all(x, "t").map((t) => t.textContent).join(""), ...base, i: true });
      } else if (x.localName === "drawing" || x.localName === "pict" || x.localName === "object") {
        const ref = at(all(x, "blip")[0], "embed") || at(all(x, "imagedata")[0], "id");
        const path = rels.get(ref)?.to.replace(/^\/?(word\/)?/, "word/").replace(/\/\.\//g, "/");
        const e = all(x, "extent")[0], data = path ? files[path] : undefined;
        const img = data && picture(data, +at(e, "cx") / 12700 || 0, +at(e, "cy") / 12700 || 0, at(all(x, "docPr")[0], "descr"));
        if (img) out.blocks.push({ t: "img", img });
        else if (ref || all(x, "graphicData").length) notes.add("pictures");
        // Text boxes come after the paragraph they are tied to.
        for (const box of all(x, "txbxContent")) out.blocks.push(...walk(box));
      } else inline(x, base, out);
    }
  };
  const para = (p: Element): Block[] => {
    const pPr = kid(p, "pPr"), id = val(kid(pPr, "pStyle"));
    const lv = level(id, pPr), li = lv ? null : list(pPr, id);
    const out: Out = { runs: [], blocks: [] };
    const base = lv ? {} : { ...(styled(id, "b") ? { b: true as const } : {}), ...(styled(id, "i") ? { i: true as const } : {}) };
    inline(p, base, out);
    const runs = trim(out.runs), jc = val(kid(pPr, "jc"));
    const align = jc === "center" ? "center" : /^(right|end)$/.test(jc) ? "right" : jc === "both" ? "justify" : undefined;
    const text: Block[] = !runs.length ? [] : lv ? [{ t: "h", level: Math.min(6, lv), runs: runs.map((r) => ({ ...r, b: undefined })) }] : li ? [{ t: "li", ...li, runs }] : [{ t: "p", runs, ...(align ? { align } : {}), ...(/quote|zitat/i.test(id) ? { quote: true as const } : {}) }];
    // A page break in front of the text stays in front.
    const first = out.blocks[0]?.t === "page" ? out.blocks.splice(0, 1) : [];
    return on(pPr, "pageBreakBefore") ? [{ t: "page" }, ...text, ...out.blocks] : [...first, ...text, ...out.blocks];
  };
  function walk(root: Element): Block[] {
    const out: Block[] = [];
    for (const n of kids(root)) {
      if (n.localName === "p") out.push(...para(n));
      else if (n.localName === "tbl") {
        const extra: Block[] = [];
        const rows = kids(n).filter((x) => x.localName === "tr").map((tr) =>
          kids(tr).filter((x) => x.localName === "tc").flatMap((tc) => {
            const inside = walk(tc);
            extra.push(...inside.filter((b) => b.t === "img"));
            const cell: Run[] = [];
            for (const b of inside) {
              const r = b.t === "table" ? [{ s: b.rows.map((l) => l.map(tell).join("\t")).join("\n") }] : "runs" in b ? (b.t === "li" ? [{ s: b.ordered ? `${b.n}. ` : "• " }, ...b.runs] : b.t === "h" ? b.runs.map((x) => ({ ...x, b: true as const })) : b.runs) : [];
              if (r.length) cell.push(...(cell.length ? [{ s: "\n" }] : []), ...r);
            }
            // A cell over several columns keeps the ones after it in place.
            const span = Math.min(60, +val(kid(kid(tc, "tcPr"), "gridSpan")) || 1);
            return [join(cell), ...Array.from({ length: span - 1 }, () => [] as Run[])];
          }));
        if (rows.length) out.push({ t: "table", rows: even(rows), header: rows.length > 1 }, ...extra);
      } else if (/^(sdt|sdtContent|ins|moveTo|smartTag|customXml)$/.test(n.localName)) out.push(...walk(n));
      else if (n.localName === "oMathPara") { notes.add("formulas"); out.push({ t: "p", align: "center", runs: [{ s: all(n, "t").map((t) => t.textContent).join(""), i: true }] }); }
    }
    return out;
  }
  const blocks = walk(body);
  if (feet.length) {
    const parts = { footnote: xml(files["word/footnotes.xml"]), endnote: xml(files["word/endnotes.xml"]) };
    blocks.push({ t: "hr" });
    for (let i = 0; i < feet.length; i++) {
      const [part, id] = feet[i].split(":") as ["footnote" | "endnote", string];
      const n = all(parts[part], part).find((x) => at(x, "id") === id);
      const text = n ? walk(n).flatMap((b) => ("runs" in b ? b.runs : [])) : [];
      blocks.push({ t: "p", runs: [{ s: String(i + 1), v: "sup" }, { s: " " }, ...text] });
    }
  }
  return { title: titleOf(blocks, bareName(name)), blocks, notes };
}
const tell = (r: Run[]) => r.map((x) => x.s).join("");
const even = (rows: Run[][][]) => { const n = Math.max(...rows.map((r) => r.length)); return rows.map((r) => [...r, ...Array.from({ length: n - r.length }, () => [] as Run[])]); };

/* ---------- OpenDocument text ---------- */
function odt(files: Unzipped, name: string): Doc {
  const doc = xml(files["content.xml"]);
  const body = all(doc, "text").find((x) => x.parentElement?.localName === "body");
  if (!body) throw new ConvertError(files["META-INF/manifest.xml"] && strFromU8(files["META-INF/manifest.xml"]).includes("encryption-data") ? "locked" : "read");
  const notes = new Set<Note>();
  const styles = new Map([...all(xml(files["styles.xml"]), "style"), ...all(doc, "style")].map((s) => [at(s, "name"), s]));
  const lists = new Map([...all(xml(files["styles.xml"]), "list-style"), ...all(doc, "list-style")].map((s) => [at(s, "name"), s]));
  const look = (id: string) => {
    const f: Omit<Run, "s"> = {};
    let align = "", before = false;
    for (let s = styles.get(id), i = 0; s && i < 12; s = styles.get(at(s, "parent-style-name")), i++) {
      const t = kid(s, "text-properties"), p = kid(s, "paragraph-properties");
      const w = at(t, "font-weight"), st = at(t, "font-style");
      if (w && !("b" in f)) f.b = /bold|[6-9]00/.test(w) || undefined;
      if (st && !("i" in f)) f.i = st === "italic" || undefined;
      const u = at(t, "text-underline-style"), x = at(t, "text-line-through-style"), v = at(t, "text-position");
      if (u && !("u" in f)) f.u = u !== "none" || undefined;
      if (x && !("x" in f)) f.x = x !== "none" || undefined;
      if (v && !("v" in f)) f.v = /^(super|[1-9])/.test(v) ? "sup" : /^(sub|-)/.test(v) ? "sub" : undefined;
      align ||= at(p, "text-align");
      before ||= at(p, "break-before") === "page";
    }
    return { f, align, before };
  };
  const cm = (s: string) => { const m = /^([\d.]+)(cm|mm|in|pt)$/.exec(s); return m ? +m[1] * { cm: 28.35, mm: 2.835, in: 72, pt: 1 }[m[2] as "cm"] : 0; };
  const feet: Run[][] = [];
  const inline = (n: Element, base: Omit<Run, "s">, out: Run[], imgs: Block[]) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) { out.push({ s: (c.textContent ?? "").replace(/[ \t\r\n]+/g, " "), ...base }); continue; }
      if (c.nodeType !== 1) continue;
      const x = c as Element;
      if (x.localName === "s") out.push({ s: " ".repeat(+at(x, "c") || 1), ...base });
      else if (x.localName === "tab") out.push({ s: "\t", ...base });
      else if (x.localName === "line-break") out.push({ s: "\n", ...base });
      else if (x.localName === "span") inline(x, { ...base, ...look(at(x, "style-name")).f }, out, imgs);
      else if (x.localName === "a") inline(x, /^(https?:|mailto:)/i.test(at(x, "href")) ? { ...base, href: at(x, "href") } : base, out, imgs);
      else if (x.localName === "note") {
        const r: Run[] = [];
        for (const p of all(kid(x, "note-body"), "p")) inline(p, {}, r, []);
        feet.push(r);
        out.push({ s: String(feet.length), v: "sup" });
      } else if (x.localName === "frame") {
        const im = kid(x, "image"), data = files[at(im, "href").replace(/^\.\//, "")];
        const img = data && picture(data, cm(at(x, "width")), cm(at(x, "height")));
        if (img) imgs.push({ t: "img", img });
        else if (kid(x, "object")) notes.add("formulas");
        else if (im) notes.add("pictures");
        const box = kid(x, "text-box");
        if (box) imgs.push(...walk(box));
      } else if (!/^(annotation|annotation-end|tracked-changes|bookmark.*|soft-page-break)$/.test(x.localName)) inline(x, base, out, imgs);
    }
  };
  const items = (l: Element, depth: number, style: string): Block[] => {
    style = at(l, "style-name") || style;
    const lvl = kids(lists.get(style)).find((x) => +at(x, "level") === depth + 1);
    const ordered = lvl?.localName === "list-level-style-number" && !!at(lvl, "num-format");
    let n = 0;
    return kids(l).flatMap((i) => {
      let first = i.localName === "list-item";
      return kids(i).flatMap((x): Block[] => {
        if (x.localName === "list") return items(x, depth + 1, style);
        return walk({ children: [x] } as unknown as Element).map((b): Block => {
          if (!first || b.t !== "p") return b;
          first = false;
          return { t: "li", depth, ordered, n: ++n, runs: b.runs };
        });
      });
    });
  };
  function walk(root: Element): Block[] {
    const out: Block[] = [];
    for (const n of kids(root)) {
      if (n.localName === "p" || n.localName === "h") {
        const l = look(at(n, "style-name")), runs: Run[] = [], imgs: Block[] = [];
        const title = /^(Title|Titel)$/.test(at(n, "style-name")) || /^(Title|Titel)$/.test(at(styles.get(at(n, "style-name")), "parent-style-name"));
        const head = n.localName === "h" || title;
        inline(n, head ? {} : l.f, runs, imgs);
        const r = trim(runs);
        if (l.before && out.length) out.push({ t: "page" });
        const align = l.align === "center" ? "center" : /^(end|right)$/.test(l.align) ? "right" : l.align === "justify" ? "justify" : undefined;
        if (r.length) out.push(head ? { t: "h", level: title ? 1 : Math.min(6, +at(n, "outline-level") || 1), runs: r } : { t: "p", runs: r, ...(align ? { align } : {}) });
        out.push(...imgs);
      } else if (n.localName === "list") out.push(...items(n, 0, ""));
      else if (n.localName === "table") {
        const rows = all(n, "table-row").map((tr) => kids(tr).filter((c) => /^(covered-)?table-cell$/.test(c.localName)).flatMap((c) => {
          const cell: Run[] = [];
          for (const b of walk(c)) if ("runs" in b) cell.push(...(cell.length ? [{ s: "\n" }] : []), ...b.runs);
          return Array.from({ length: Math.min(60, +at(c, "number-columns-repeated") || 1) }, () => join(cell));
        }));
        if (rows.length) out.push({ t: "table", rows: even(rows), header: rows.length > 1 });
      } else if (/^(section|index-body|table-of-content|illustration-index|table-index|bibliography|alphabetical-index|index-title)$/.test(n.localName)) out.push(...walk(n));
    }
    return out;
  }
  const blocks = walk(body);
  if (feet.length) blocks.push({ t: "hr" }, ...feet.map((r, i): Block => ({ t: "p", runs: [{ s: String(i + 1), v: "sup" }, { s: " " }, ...r] })));
  return { title: titleOf(blocks, bareName(name)), blocks, notes };
}

/* ---------- HTML ---------- */
const BLOCK = /^(address|article|aside|blockquote|body|dd|details|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|ul|center)$/;
const SKIP = /^(script|style|noscript|template|head|title|iframe|object|svg|math|select|button|input|textarea|video|audio|canvas|link|meta)$/;
export function html(src: string | Document, name: string, find?: (src: string) => Uint8Array | undefined): Doc {
  // Nothing in such a document runs or loads: it is only looked at.
  const doc = typeof src === "string" ? new DOMParser().parseFromString(src, "text/html") : src;
  const notes = new Set<Note>();
  const blocks: Block[] = [];
  let runs: Run[] = [];
  const say = (r: Run[]) => r.map((x) => x.s).join("");
  const align = (e: Element) => { const a = /text-align:\s*(center|right|justify)/.exec(e.getAttribute("style") ?? "")?.[1] ?? e.getAttribute("align") ?? (e.localName === "center" ? "center" : ""); return /^(center|right|justify)$/.test(a) ? (a as "center") : undefined; };
  type Ctx = { f: Omit<Run, "s">; make: (r: Run[]) => Block };
  const flush = (make: Ctx["make"]) => {
    const r = trim(runs);
    runs = [];
    if (r.length) blocks.push(make(r));
  };
  const p: Ctx["make"] = (r) => ({ t: "p", runs: r });
  const walk = (n: Node, c: Ctx, depth: number) => {
    for (const x of n.childNodes) {
      if (x.nodeType === 3) {
        const t = (x.textContent ?? "").replace(/[ \t\r\n\f]+/g, " ");
        const last = runs.at(-1)?.s ?? "";
        runs.push({ s: /(^|[ \n])$/.test(last) && (!last || !say(runs).trim() || /[ \n]$/.test(last)) ? t.replace(/^ /, "") : t, ...c.f });
        continue;
      }
      if (x.nodeType !== 1) continue;
      const e = x as Element, tag = e.localName;
      if (SKIP.test(tag)) { if (tag === "svg") notes.add("pictures"); if (tag === "math") { notes.add("formulas"); runs.push({ s: e.textContent ?? "", ...c.f, i: true }); } continue; }
      if (tag === "br") { runs.push({ s: "\n", ...c.f }); continue; }
      if (tag === "img" || tag === "image") {
        const u = e.getAttribute("src") ?? at(e, "href");
        const data = /^data:image\/[\w.+-]+;base64,/.test(u) ? Uint8Array.from(atob(u.slice(u.indexOf(",") + 1).replace(/\s/g, "")), (q) => q.charCodeAt(0)) : find?.(u);
        const px = (k: string) => (/^\d+(px)?$/.test(e.getAttribute(k) ?? "") ? parseInt(e.getAttribute(k)!) * 0.75 : 0);
        const img = data && picture(data, px("width"), px("height"), e.getAttribute("alt") ?? "");
        if (img) { flush(c.make); blocks.push({ t: "img", img }); } else notes.add("pictures");
        continue;
      }
      if (!BLOCK.test(tag)) {
        const href = tag === "a" ? (e.getAttribute("href") ?? "") : "", st = e.getAttribute("style") ?? "";
        walk(e, { ...c, f: { ...c.f,
          ...(/^(b|strong|th)$/.test(tag) || /font-weight:\s*(bold|[6-9]00)/.test(st) ? { b: true } : {}), ...(/^(i|em|cite|dfn|var)$/.test(tag) || /font-style:\s*italic/.test(st) ? { i: true } : {}),
          ...(/^(u|ins)$/.test(tag) ? { u: true } : {}), ...(/^(s|del|strike)$/.test(tag) ? { x: true } : {}), ...(/^(code|kbd|samp|tt)$/.test(tag) ? { code: true } : {}),
          ...(tag === "sup" ? { v: "sup" } : tag === "sub" ? { v: "sub" } : {}), ...(/^(https?:|mailto:)/i.test(href) ? { href } : {}) } as Omit<Run, "s"> }, depth);
        continue;
      }
      flush(c.make);
      const a = align(e);
      if (/^h[1-6]$/.test(tag)) { walk(e, { f: {}, make: (r) => ({ t: "h", level: +tag[1], runs: r }) }, depth); flush((r) => ({ t: "h", level: +tag[1], runs: r })); }
      else if (tag === "hr") blocks.push({ t: "hr" });
      else if (tag === "pre") blocks.push({ t: "pre", s: (e.textContent ?? "").replace(/\r/g, "").replace(/^\n|\s+$/g, "") });
      else if (tag === "table") table(e);
      else if (tag === "ul" || tag === "ol") {
        let i = +(e.getAttribute("start") ?? 1) || 1;
        for (const li of e.children) {
          if (li.localName === "ul" || li.localName === "ol") { walk({ childNodes: [li] } as unknown as Node, c, depth + 1); continue; }
          let first = true;
          const n = i++, d = depth;
          const make: Ctx["make"] = (r) => { if (!first) return { t: "p", runs: r }; first = false; return { t: "li", depth: d, ordered: tag === "ol", n, runs: r }; };
          walk(li, { f: c.f, make }, depth + 1);
          flush(make);
        }
      } else {
        const make: Ctx["make"] = tag === "blockquote" ? (r) => ({ t: "p", runs: r, quote: true }) : a ? (r) => ({ t: "p", runs: r, align: a }) : c.make;
        walk(e, { f: tag === "dt" || tag === "summary" ? { ...c.f, b: true } : c.f, make }, depth);
        flush(make);
      }
    }
  };
  const table = (e: Element) => {
    const own = [...e.querySelectorAll("tr")].filter((tr) => tr.closest("table") === e);
    // A table without real rows of data is often only there for the layout.
    if (e.querySelector("table") || own.every((tr) => tr.children.length < 2)) { for (const tr of own) for (const td of tr.children) { walk(td, { f: {}, make: p }, 0); flush(p); } return; }
    const keep = blocks.splice(0);
    const open: number[] = [];
    const rows = own.map((tr) => {
      const row: Run[][] = [];
      const skip = () => { while (open[row.length] > 0) { open[row.length]--; row.push([]); } };
      for (const td of tr.children) {
        if (!/^t[dh]$/.test(td.localName)) continue;
        skip();
        walk(td, { f: {}, make: p }, 0);
        flush(p);
        const cell: Run[] = [];
        for (const b of blocks.splice(0)) {
          if (b.t === "img") { keep.push(b); continue; }
          const r = b.t === "li" ? [{ s: b.ordered ? `${b.n}. ` : "• " }, ...b.runs] : "runs" in b ? b.runs : b.t === "pre" ? [{ s: b.s }] : [];
          if (r.length) cell.push(...(cell.length ? [{ s: "\n" }] : []), ...r);
        }
        const wide = Math.min(60, Math.max(1, +(td.getAttribute("colspan") ?? 1) || 1)), high = Math.min(1000, +(td.getAttribute("rowspan") ?? 1) || 1);
        for (let i = 0; i < wide; i++) { if (high > 1) open[row.length] = high - 1; row.push(i ? [] : join(cell)); }
      }
      skip();
      return row;
    });
    blocks.push(...keep);
    const cap = e.querySelector("caption")?.textContent?.trim();
    if (cap) blocks.push({ t: "p", runs: [{ s: cap, b: true }] });
    const full = rows.filter((r) => r.length);
    if (full.length) blocks.push({ t: "table", rows: even(full), header: !!own[0]?.querySelector("th") || !!e.querySelector("thead") });
  };
  walk(doc.body ?? doc.documentElement, { f: {}, make: p }, 0);
  flush(p);
  return { title: doc.title?.trim() || titleOf(blocks, bareName(name)), blocks, notes };
}

/* ---------- Markdown and plain text ---------- */
export function md(src: string, name: string): Doc {
  const text = src.replace(/\r\n?/g, "\n").replace(/^---\n[\s\S]*?\n---\n/, "");
  const blocks: Block[] = [], notes = new Set<Note>();
  let part: string[] = [];
  const add = (s: string) => { if (s.trim()) { const d = html(markdown(s), name); blocks.push(...d.blocks); d.notes.forEach((n) => notes.add(n)); } };
  const lines = text.split("\n");
  let code = false;
  for (let i = 0; i < lines.length; i++) {
    if (/^```/.test(lines[i])) code = !code;
    // Tables are not part of the small Markdown reader, so they are taken out first.
    if (!code && lines[i].includes("|") && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1] ?? "") && lines[i + 1].includes("|")) {
      add(part.join("\n"));
      part = [];
      const own: string[] = [];
      while (i < lines.length && lines[i].includes("|")) own.push(lines[i++]);
      i--;
      const g = fromMarkdown(own.map((l) => (l.trim().startsWith("|") ? l : `| ${l} |`)).join("\n"));
      if (g) blocks.push({ t: "table", header: true, rows: square(g).map((r) => r.map((c) => { const d = html(markdown(c), ""); return d.blocks.flatMap((b) => ("runs" in b ? b.runs : [])); })) });
    } else part.push(lines[i]);
  }
  add(part.join("\n"));
  nest(blocks, text);
  if (/!\[[^\]]*\]\(/.test(text)) notes.add("pictures");
  return { title: titleOf(blocks, bareName(name)), blocks, notes };
}
/** The depth of list items, which the small reader does not keep, from their indent. */
function nest(blocks: Block[], text: string) {
  const deep = [...text.matchAll(/^([ \t]*)(?:[-*+]|\d+[.)])\s+\S/gm)].map((m) => m[1].replace(/\t/g, "    ").length);
  const li = blocks.filter((b) => b.t === "li");
  if (li.length !== deep.length) return;
  const open: number[] = [];
  li.forEach((b, i) => {
    while (open.length && deep[i] <= open.at(-1)!) open.pop();
    b.depth = Math.min(8, open.length);
    open.push(deep[i]);
    b.n = 0;
  });
}

export function txt(src: string, name: string): Doc {
  const lines = src.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  // Every line stays a line; an empty one ends the paragraph.
  for (const p of lines.join("\n").split(/\n[ \t]*\n+/)) {
    const s = p.replace(/^\n+|\s+$/g, "");
    if (s) blocks.push({ t: "p", runs: [{ s }] });
  }
  return { title: bareName(name), blocks, notes: new Set() };
}

/* ---------- EPUB ---------- */
function epub(files: Unzipped, name: string): Doc {
  const opf = at(all(xml(files["META-INF/container.xml"]), "rootfile")[0], "full-path");
  const pkg = xml(files[opf]);
  if (!pkg) throw new ConvertError("read");
  if (files["META-INF/encryption.xml"] && all(xml(files["META-INF/encryption.xml"]), "EncryptedData").some((e) => /x?html$/i.test(at(all(e, "CipherReference")[0], "URI")))) throw new ConvertError("locked");
  const path = (base: string, to: string) => { const out: string[] = []; for (const p of [...base.split("/").slice(0, -1), ...decodeURIComponent(to.split("#")[0]).split("/")]) if (p === "..") out.pop(); else if (p && p !== ".") out.push(p); return out.join("/"); };
  const items = new Map(all(pkg, "item").map((i) => [at(i, "id"), path(opf, at(i, "href"))]));
  const blocks: Block[] = [], notes = new Set<Note>();
  for (const ref of all(pkg, "itemref")) {
    const file = items.get(at(ref, "idref")) ?? "", data = files[file];
    if (!data || at(ref, "linear") === "no") continue;
    // Read as HTML, which forgives; empty tags of XHTML would swallow what follows them.
    const src = strFromU8(data).replace(/<(title|script|a|p|div|span|td|th|i|b|em|strong)(\s[^<>]*)?\/>/gi, "<$1$2></$1>");
    const d = html(src, name, (u) => files[path(file, u)]);
    if (d.blocks.length && blocks.length) blocks.push({ t: "page" });
    blocks.push(...d.blocks);
    d.notes.forEach((n) => notes.add(n));
  }
  return { title: all(pkg, "title")[0]?.textContent?.trim() || titleOf(blocks, bareName(name)), blocks, notes };
}

/* ---------- PowerPoint: the words, slide by slide ---------- */
function pptx(files: Unzipped, name: string): Doc {
  const rel = new Map(all(xml(files["ppt/_rels/presentation.xml.rels"]), "Relationship").map((r) => [at(r, "Id"), `ppt/${at(r, "Target").replace(/^\/?(ppt\/)?/, "")}`]));
  const order = all(xml(files["ppt/presentation.xml"]), "sldId").map((s) => rel.get([...s.attributes].find((a) => a.localName === "id" && a.prefix)?.value ?? "") ?? "").filter((p) => files[p]);
  if (!order.length) throw new ConvertError("read");
  const blocks: Block[] = [], notes = new Set<Note>(["slides"]);
  order.forEach((p, i) => {
    const s = xml(files[p]);
    const own = new Map(all(xml(files[p.replace(/([^/]+)$/, "_rels/$1.rels")]), "Relationship").map((r) => [at(r, "Id"), at(r, "Target").replace(/^\.\.\//, "ppt/").replace(/^\//, "")]));
    if (i) blocks.push({ t: "page" });
    const text = (n: Element) => trim(all(n, "p").flatMap((x, k) => [...(k ? [{ s: "\n" }] : []), ...runsOf(x)]));
    const runsOf = (x: Element): Run[] => kids(x).flatMap((r): Run[] => (r.localName === "br" ? [{ s: "\n" }] : /^(r|fld)$/.test(r.localName) ? [{ s: kid(r, "t")?.textContent ?? "", ...(at(kid(r, "rPr"), "b") === "1" ? { b: true } : {}), ...(at(kid(r, "rPr"), "i") === "1" ? { i: true } : {}) }] : []));
    let titled = false;
    const rest: Block[] = [];
    const visit = (n: Element) => {
      for (const x of kids(n)) {
        if (x.localName === "grpSp") visit(x);
        else if (x.localName === "sp") {
          const kind = at(all(x, "ph")[0], "type"), body = kid(x, "txBody");
          if (!body || /^(sldNum|dt|ftr)$/.test(kind)) continue;
          if (/^(title|ctrTitle)$/.test(kind) && !titled) { const r = text(body).map((q) => ({ ...q, s: q.s.replace(/\n/g, " "), b: undefined })); if (r.length) { titled = true; blocks.push({ t: "h", level: 2, runs: r }); } continue; }
          const list = !kind ? !!all(body, "buChar").length : kind === "body" || kind === "obj";
          for (const q of kids(body).filter((k) => k.localName === "p")) {
            const r = trim(runsOf(q)), pr = kid(q, "pPr");
            if (r.length) rest.push(list && !kid(pr, "buNone") ? { t: "li", depth: Math.min(8, +at(pr, "lvl") || 0), ordered: !!kid(pr, "buAutoNum"), n: 0, runs: r } : { t: "p", runs: r });
          }
        } else if (x.localName === "graphicFrame") {
          const rows = all(x, "tr").map((tr) => kids(tr).filter((c) => c.localName === "tc").map(text));
          if (rows.length) rest.push({ t: "table", rows: even(rows), header: rows.length > 1 });
        } else if (x.localName === "pic") {
          const e = all(x, "ext").find((k) => at(k, "cx")), data = files[own.get(at(all(x, "blip")[0], "embed")) ?? ""];
          const img = data && picture(data, +at(e, "cx") / 12700, +at(e, "cy") / 12700, at(all(x, "cNvPr")[0], "descr"));
          if (img) rest.push({ t: "img", img }); else notes.add("pictures");
        }
      }
    };
    const tree = all(s, "spTree")[0];
    if (tree) visit(tree);
    if (!titled) blocks.push({ t: "h", level: 2, runs: [{ s: `${i + 1}` }] });
    blocks.push(...rest);
  });
  return { title: bareName(name), blocks, notes };
}

/* ---------- PDF ---------- */
async function pdf(blob: Blob, name: string, lang: "de" | "en"): Promise<Doc> {
  const { readPdfModel } = await import("@/apps/write/format/pdf");
  const m = await readPdfModel(blob, lang).catch((e: { why?: string }) => { throw new ConvertError(e?.why === "locked" ? "locked" : e?.why === "scan" ? "scan" : "read"); });
  const blocks: Block[] = [];
  for (const p of m.paras) {
    // Bullets from symbol fonts have private numbers, and several points can arrive as one paragraph.
    const s = p.text.replace(/\ufffc/g, "").replace(/[\uf0b7\uf0a7\uf0d8\uf076]/g, "•").trim();
    if (!s) continue;
    if (/^[•▪‣◦●]\s/.test(s)) {
      for (const one of s.split(/\s*[•▪‣◦●]\s+/)) {
        // A numbered list right after it may have run in too: "last point 1. First 2. Second".
        const parts = / 1\. .+ 2\. /s.test(` ${one}`) ? ` ${one}`.split(/ (?=\d{1,2}\. )/) : [one];
        for (const x of parts) {
          const num = parts.length > 1 && /^(\d{1,2})\. (.+)$/s.exec(x);
          if (x.trim()) blocks.push({ t: "li", depth: 0, ordered: !!num, n: num ? +num[1] : 0, runs: [{ s: (num ? num[2] : x).trim() }] });
        }
      }
      continue;
    }
    const li = p.kind === "list" ? /^([•·▪‣◦–*-]|\d{1,3}[.)])\s+([\s\S]+)$/.exec(s) : null;
    if ((p.kind === "heading" || p.kind === "title") && s.length < 200) blocks.push({ t: "h", level: Math.min(6, Math.max(1, p.level || (p.kind === "title" ? 1 : 2))), runs: [{ s: s.replace(/\n/g, " ") }] });
    else if (li) blocks.push({ t: "li", depth: 0, ordered: /\d/.test(li[1]), n: parseInt(li[1]) || 0, runs: [{ s: li[2] }] });
    else if (p.kind === "code") blocks.push({ t: "pre", s });
    else blocks.push({ t: "p", runs: [{ s }], ...(p.align === "center" ? { align: "center" as const } : {}), ...(p.kind === "quote" ? { quote: true as const } : {}) });
  }
  if (!blocks.length) throw new ConvertError("scan");
  return { title: titleOf(blocks, bareName(name)), blocks, notes: new Set(["plain"]) };
}

export async function readDoc(blob: Blob, name: string, ext: string, lang: "de" | "en"): Promise<Doc> {
  const d = await (async () => {
    if (ext === "pdf") return pdf(blob, name, lang);
    if (/^(docx|docm|dotx)$/.test(ext)) return docx(await unzip(blob), name);
    if (/^o[dt]t$/.test(ext)) return odt(await unzip(blob), name);
    if (/^pp|^po/.test(ext)) return pptx(await unzip(blob), name);
    if (ext === "epub") return epub(await unzip(blob), name);
    if (ext === "rtf") return readRtf(new Uint8Array(await blob.arrayBuffer()), name);
    const s = await fileText(blob);
    return /html?$/.test(ext) ? html(s, name) : /^(md|markdown)$/.test(ext) ? md(s, name) : txt(s, name);
  })();
  count(d.blocks);
  return d;
}
