import { strToU8, zipSync, type Zippable } from "fflate";
import { wordText } from "@/apps/table/docx";
import { draw } from "./image";
import { plain, type Block, type Doc, type Img, type Run } from "./doc";
import { MIME, type Target } from "./formats";

type Lang = "de" | "en";
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
/** Also without the control characters that XML forbids. */
const esc = (s: string) => wordText(s).replace(/"/g, "&quot;");
const blob = (b: Uint8Array | string, to: Target) => new Blob([b as BlobPart], { type: MIME[to] + (typeof b === "string" ? ";charset=utf-8" : "") });
const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };
/** No wider and higher than the page. */
const fit = (i: Img, W = 454, H = 660) => { const k = Math.min(1, W / i.w, H / i.h); return { w: i.w * k, h: i.h * k }; };
/** Office programs do not all know WebP. */
async function officePictures(d: Doc) {
  for (const b of d.blocks) if (b.t === "img" && b.img.mime === "image/webp") {
    const c = await draw(new Blob([b.img.data as BlobPart], { type: b.img.mime }), "webp");
    b.img = { ...b.img, mime: "image/png", data: new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer()) };
  }
}
/** Lists: each one that starts anew gets a number of its own. */
function lists(blocks: Block[]) {
  const of = new Map<Block, number>(), starts: { ordered: boolean[]; first: number[] }[] = [];
  let open = -1;
  let last: number[] = [];
  for (const b of blocks) {
    if (b.t !== "li") { if (b.t !== "img") open = -1; continue; }
    const cur = starts[open];
    if (open < 0 || (cur.ordered[b.depth] !== undefined && (cur.ordered[b.depth] !== b.ordered || (b.depth === 0 && b.ordered && b.n !== (last[0] ?? 0) + 1)))) { starts.push({ ordered: [], first: [] }); open = starts.length - 1; last = []; }
    if (starts[open].ordered[b.depth] === undefined) { starts[open].ordered[b.depth] = b.ordered; starts[open].first[b.depth] = b.n || 1; }
    last[b.depth] = b.n;
    of.set(b, open);
  }
  return { of, starts };
}

/* ---------- Word ---------- */
const wRun = (r: Run, link = false) => {
  const p = `${r.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : ""}${r.b ? "<w:b/>" : ""}${r.i ? "<w:i/>" : ""}${r.x ? "<w:strike/>" : ""}${link ? '<w:color w:val="0563C1"/>' : ""}${r.u || link ? '<w:u w:val="single"/>' : ""}${r.v ? `<w:vertAlign w:val="${r.v === "sup" ? "superscript" : "subscript"}"/>` : ""}`;
  return `<w:r>${p ? `<w:rPr>${p}</w:rPr>` : ""}${r.s.split(/(\n|\t)/).map((t) => (t === "\n" ? "<w:br/>" : t === "\t" ? "<w:tab/>" : t ? `<w:t xml:space="preserve">${wordText(t)}</w:t>` : "")).join("")}</w:r>`;
};
async function docx(d: Doc, lang: Lang) {
  await officePictures(d);
  const rels: string[] = ['<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>', '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>'];
  const files: Zippable = {};
  const links = new Map<string, string>();
  const rel = (type: string, to: string, out = false) => { const id = `rId${rels.length + 1}`; rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${esc(to)}"${out ? ' TargetMode="External"' : ""}/>`); return id; };
  const text = (rs: Run[]) => rs.map((r) => { if (!r.href) return wRun(r); let id = links.get(r.href); if (!id) links.set(r.href, (id = rel("hyperlink", r.href, true))); return `<w:hyperlink r:id="${id}">${wRun(r, true)}</w:hyperlink>`; }).join("");
  const { of, starts } = lists(d.blocks);
  let pic = 0;
  const body = d.blocks.map((b, i): string => {
    if (b.t === "p") return `<w:p><w:pPr>${b.quote ? '<w:pStyle w:val="Quote"/>' : ""}${b.align ? `<w:jc w:val="${b.align === "justify" ? "both" : b.align}"/>` : ""}</w:pPr>${text(b.runs)}</w:p>`;
    if (b.t === "h") return `<w:p><w:pPr><w:pStyle w:val="Heading${b.level}"/></w:pPr>${text(b.runs)}</w:p>`;
    if (b.t === "li") return `<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="${b.depth}"/><w:numId w:val="${of.get(b)! + 1}"/></w:numPr></w:pPr>${text(b.runs)}</w:p>`;
    if (b.t === "pre") return `<w:p><w:pPr><w:pStyle w:val="Code"/></w:pPr>${wRun({ s: b.s })}</w:p>`;
    if (b.t === "hr") return '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="A0A0A8"/></w:pBdr></w:pPr></w:p>';
    if (b.t === "page") return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    if (b.t === "img") {
      const n = ++pic, path = `media/image${n}.${EXT[b.img.mime]}`, s = fit(b.img), cx = Math.round(s.w * 12700), cy = Math.round(s.h * 12700);
      files[`word/${path}`] = [b.img.data, { level: 0 }];
      return `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Picture ${n}"${b.img.alt ? ` descr="${esc(b.img.alt)}"` : ""}/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="Picture ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rel("image", path)}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
    }
    const w = widths(b.rows, 9070);
    const line = (n: string) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="8A8A94"/>`;
    const rows = b.rows.map((r, y) => `<w:tr>${b.header && !y ? "<w:trPr><w:tblHeader/></w:trPr>" : ""}${r.map((c, x) => `<w:tc><w:tcPr><w:tcW w:w="${w[x]}" w:type="dxa"/>${b.header && !y ? '<w:shd w:val="clear" w:color="auto" w:fill="EDEDF2"/>' : ""}</w:tcPr><w:p><w:pPr><w:spacing w:before="40" w:after="40"/></w:pPr>${text(b.header && !y ? c.map((q) => ({ ...q, b: true })) : c)}</w:p></w:tc>`).join("")}</w:tr>`).join("");
    // Two tables in a row would grow together in Word, and one at the end needs a paragraph after it.
    const gap = !d.blocks[i + 1] || d.blocks[i + 1].t === "table" ? "<w:p/>" : "";
    return `<w:tbl><w:tblPr><w:tblW w:w="${w.reduce((a, q) => a + q, 0)}" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(line).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${w.map((q) => `<w:gridCol w:w="${q}"/>`).join("")}</w:tblGrid>${rows}</w:tbl>${gap}`;
  }).join("");
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const style = (id: string, name: string, p: string, r: string, more = "") => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/>${more}<w:qFormat/><w:pPr>${p}</w:pPr><w:rPr>${r}</w:rPr></w:style>`;
  const abs = starts.map((s, n) => `<w:abstractNum w:abstractNumId="${n}"><w:multiLevelType w:val="hybridMultilevel"/>${Array.from({ length: 9 }, (_, l) => `<w:lvl w:ilvl="${l}"><w:start w:val="${s.first[l] ?? 1}"/><w:numFmt w:val="${s.ordered[l] ? "decimal" : "bullet"}"/><w:lvlText w:val="${s.ordered[l] ? `%${l + 1}.` : ["•", "◦", "▪"][l % 3]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 * (l + 1) + 60}" w:hanging="360"/></w:pPr></w:lvl>`).join("")}</w:abstractNum>`).join("");
  Object.assign(files, Object.fromEntries(Object.entries({
    "[Content_Types].xml": `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    "_rels/.rels": `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    "docProps/core.xml": `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(d.title)}</dc:title></cp:coreProperties>`,
    "word/_rels/document.xml.rels": `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join("")}</Relationships>`,
    "word/numbering.xml": `${XML}<w:numbering ${NS}>${abs}${starts.map((_, n) => `<w:num w:numId="${n + 1}"><w:abstractNumId w:val="${n}"/></w:num>`).join("")}</w:numbering>`,
    "word/styles.xml": `${XML}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="${lang === "de" ? "de-DE" : "en-GB"}"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="269" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>${[36, 30, 26, 24, 22, 22].map((z, l) => style(`Heading${l + 1}`, `heading ${l + 1}`, `<w:keepNext/><w:keepLines/><w:spacing w:before="${l ? 280 : 360}" w:after="100"/><w:outlineLvl w:val="${l}"/>`, `<w:b/><w:sz w:val="${z}"/><w:szCs w:val="${z}"/>`, '<w:next w:val="Normal"/>')).join("")}${style("ListParagraph", "List Paragraph", '<w:spacing w:after="60"/>', "")}${style("Quote", "Quote", '<w:ind w:left="480" w:right="480"/>', "<w:i/>")}${style("Code", "Code", '<w:spacing w:line="240" w:lineRule="auto"/>', '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/>')}</w:styles>`,
    "word/document.xml": `${XML}<w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  }).map(([k, v]) => [k, strToU8(v)])));
  return blob(zipSync({ "[Content_Types].xml": files["[Content_Types].xml"], ...files }), "docx");
}

/** Column widths: room for the longest word, the rest by how much is in them. */
export function widths(rows: Run[][][], room: number, unit = 105): number[] {
  const n = rows[0]?.length ?? 0;
  const t = rows.map((r) => r.map(plain));
  const need = Array.from({ length: n }, (_, i) => unit * 2.2 + unit * Math.max(1, Math.min(22, Math.max(...t.map((r) => Math.max(0, ...r[i].split(/\s+/).map((w) => w.length)))))));
  const want = Array.from({ length: n }, (_, i) => Math.max(3, Math.min(60, Math.max(...t.map((r) => Math.max(0, ...r[i].split("\n").map((l) => l.length)))))));
  const least = need.reduce((a, b) => a + b, 0), sum = want.reduce((a, b) => a + b, 0), k = Math.min(1, room / least), rest = Math.max(0, room - least);
  return need.map((x, i) => Math.floor(x * k + (want[i] / sum) * rest));
}

/* ---------- OpenDocument ---------- */
export const odf = (mime: string, content: string, styles = "", more: Zippable = {}) => {
  const manifest = `${XML}<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.2"><manifest:file-entry manifest:full-path="/" manifest:version="1.2" manifest:media-type="${mime}"/><manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>${styles ? '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>' : ""}${Object.keys(more).map((k) => `<manifest:file-entry manifest:full-path="${k}" manifest:media-type="${k.endsWith("png") ? "image/png" : k.endsWith("gif") ? "image/gif" : "image/jpeg"}"/>`).join("")}</manifest:manifest>`;
  // The type has to come first and uncompressed, so that programs find it.
  return zipSync({ mimetype: [strToU8(mime), { level: 0 }], "content.xml": strToU8(content), ...(styles ? { "styles.xml": strToU8(styles) } : {}), ...more, "META-INF/manifest.xml": strToU8(manifest) });
};
export const ODF_NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.2"';
/** Several blanks in a row and tabs have elements of their own. */
export const odfText = (s: string) => wordText(s).replace(/\n/g, "<text:line-break/>").replace(/\t/g, "<text:tab/>").replace(/ {2,}/g, (m) => ` <text:s text:c="${m.length - 1}"/>`);
async function odt(d: Doc, lang: Lang) {
  await officePictures(d);
  const auto = new Map<string, string>(), pics: Zippable = {};
  const style = (family: string, props: string) => { const k = `${family}|${props}`; let id = auto.get(k); if (!id) auto.set(k, (id = `a${auto.size + 1}`)); return id; };
  const text = (rs: Run[]) => rs.map((r) => {
    const p = `${r.b ? ' fo:font-weight="bold"' : ""}${r.i ? ' fo:font-style="italic"' : ""}${r.u ? ' style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"' : ""}${r.x ? ' style:text-line-through-style="solid"' : ""}${r.v ? ` style:text-position="${r.v === "sup" ? "super" : "sub"} 58%"` : ""}${r.code ? ' fo:font-family="monospace"' : ""}`;
    const t = p ? `<text:span text:style-name="${style("text", `<style:text-properties${p}/>`)}">${odfText(r.s)}</text:span>` : odfText(r.s);
    return r.href ? `<text:a xlink:type="simple" xlink:href="${esc(r.href)}">${t}</text:a>` : t;
  }).join("");
  const { of, starts } = lists(d.blocks);
  const out: string[] = [];
  let brk = false, pic = 0;
  const para = (props: string, inner: string, parent = "Standard") => {
    const p = `${props}${brk ? ' fo:break-before="page"' : ""}`;
    brk = false;
    return `<text:p text:style-name="${p ? style(`paragraph" style:parent-style-name="${parent}`, `<style:paragraph-properties${p}/>`) : parent}">${inner}</text:p>`;
  };
  // Neighbouring entries belong into one list, nested by depth.
  const run = (items: Extract<Block, { t: "li" }>[], id: number) => {
    let s = `<text:list text:style-name="L${id}">`, depth = 0, open = false;
    for (const b of items) {
      while (depth > b.depth) { s += "</text:list-item></text:list>"; depth--; }
      if (depth < b.depth) while (depth < b.depth) { if (!open) s += "<text:list-item>"; s += "<text:list>"; depth++; open = false; }
      if (open) s += "</text:list-item>";
      s += `<text:list-item><text:p text:style-name="List">${text(b.runs)}</text:p>`;
      open = true;
    }
    while (depth > 0) { s += "</text:list-item></text:list>"; depth--; }
    return `${s}</text:list-item></text:list>`;
  };
  for (let i = 0; i < d.blocks.length; i++) {
    const b = d.blocks[i];
    if (b.t === "p") out.push(para(`${b.align ? ` fo:text-align="${b.align === "right" ? "end" : b.align}"` : ""}${b.quote ? ' fo:margin-left="0.8cm" fo:margin-right="0.8cm"' : ""}`, text(b.quote ? b.runs.map((r) => ({ ...r, i: true })) : b.runs)));
    else if (b.t === "h") { out.push(`<text:h text:style-name="${brk ? style(`paragraph" style:parent-style-name="Heading_${b.level}`, '<style:paragraph-properties fo:break-before="page"/>') : `Heading_${b.level}`}" text:outline-level="${b.level}">${text(b.runs)}</text:h>`); brk = false; }
    else if (b.t === "li") { const id = of.get(b)!, items = [b]; while (d.blocks[i + 1]?.t === "li" && of.get(d.blocks[i + 1]) === id) items.push(d.blocks[++i] as typeof b); out.push(run(items, id)); }
    else if (b.t === "pre") out.push(para("", `<text:span text:style-name="${style("text", '<style:text-properties fo:font-family="monospace" fo:font-size="9.5pt"/>')}">${odfText(b.s)}</text:span>`));
    else if (b.t === "hr") out.push(para(' fo:border-bottom="0.5pt solid #a0a0a8"', ""));
    else if (b.t === "page") brk = true;
    else if (b.t === "img") {
      const path = `Pictures/${++pic}.${EXT[b.img.mime]}`, s = fit(b.img);
      pics[path] = [b.img.data, { level: 0 }];
      out.push(para("", `<draw:frame draw:name="p${pic}" text:anchor-type="as-char" svg:width="${s.w.toFixed(1)}pt" svg:height="${s.h.toFixed(1)}pt"><draw:image xlink:href="${path}" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/>${b.img.alt ? `<svg:desc>${esc(b.img.alt)}</svg:desc>` : ""}</draw:frame>`));
    } else {
      if (brk) out.push(para("", ""));
      const w = widths(b.rows, 9070), cell = style("table-cell", '<style:table-cell-properties fo:border="0.5pt solid #8a8a94" fo:padding="0.12cm"/>');
      out.push(`<table:table table:style-name="${style("table", `<style:table-properties style:width="${(w.reduce((a, q) => a + q, 0) / 20).toFixed(1)}pt" table:align="left" fo:margin-bottom="0.3cm"/>`)}">${w.map((q) => `<table:table-column table:style-name="${style("table-column", `<style:table-column-properties style:column-width="${(q / 20).toFixed(1)}pt"/>`)}"/>`).join("")}${b.rows.map((r, y) => { const t = `<table:table-row>${r.map((c) => `<table:table-cell table:style-name="${cell}" office:value-type="string"><text:p text:style-name="List">${text(b.header && !y ? c.map((q) => ({ ...q, b: true })) : c)}</text:p></table:table-cell>`).join("")}</table:table-row>`; return b.header && !y ? `<table:table-header-rows>${t}</table:table-header-rows>` : t; }).join("")}</table:table>`);
    }
  }
  const ls = starts.map((s, n) => `<text:list-style style:name="L${n}">${Array.from({ length: 9 }, (_, l) => { const p = `<style:list-level-properties text:list-level-position-and-space-mode="label-alignment"><style:list-level-label-alignment text:label-followed-by="listtab" text:list-tab-stop-position="${(0.63 * (l + 1)).toFixed(2)}cm" fo:text-indent="-0.63cm" fo:margin-left="${(0.63 * (l + 1)).toFixed(2)}cm"/></style:list-level-properties>`; return s.ordered[l] ? `<text:list-level-style-number text:level="${l + 1}" style:num-format="1" style:num-suffix="." text:start-value="${s.first[l]}">${p}</text:list-level-style-number>` : `<text:list-level-style-bullet text:level="${l + 1}" text:bullet-char="•">${p}</text:list-level-style-bullet>`; }).join("")}</text:list-style>`).join("");
  const content = `${XML}<office:document-content ${ODF_NS}><office:automatic-styles>${[...auto].map(([k, id]) => `<style:style style:name="${id}" style:family="${k.slice(0, k.indexOf("|"))}">${k.slice(k.indexOf("|") + 1)}</style:style>`).join("")}${ls}</office:automatic-styles><office:body><office:text>${out.join("")}</office:text></office:body></office:document-content>`;
  const styles = `${XML}<office:document-styles ${ODF_NS}><office:styles><style:default-style style:family="paragraph"><style:text-properties fo:font-family="Calibri, Carlito, Arial, sans-serif" fo:font-size="11pt" fo:language="${lang}" fo:country="${lang === "de" ? "DE" : "GB"}"/></style:default-style><style:style style:name="Standard" style:family="paragraph" style:class="text"><style:paragraph-properties fo:margin-bottom="0.25cm" fo:line-height="112%"/></style:style><style:style style:name="List" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:margin-bottom="0.08cm"/></style:style>${[18, 15, 13, 12, 11, 11].map((z, l) => `<style:style style:name="Heading_${l + 1}" style:display-name="Heading ${l + 1}" style:family="paragraph" style:parent-style-name="Standard" style:next-style-name="Standard" style:default-outline-level="${l + 1}"><style:paragraph-properties fo:margin-top="0.5cm" fo:margin-bottom="0.18cm" fo:keep-with-next="always"/><style:text-properties fo:font-size="${z}pt" fo:font-weight="bold"/></style:style>`).join("")}</office:styles><office:automatic-styles><style:page-layout style:name="pm"><style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" fo:margin="2.5cm"/></style:page-layout></office:automatic-styles><office:master-styles><style:master-page style:name="Standard" style:page-layout-name="pm"/></office:master-styles></office:document-styles>`;
  return blob(odf(MIME.odt, content, styles, pics), "odt");
}

/* ---------- RTF ---------- */
async function rtf(d: Doc) {
  await officePictures(d);
  const t = (s: string) => s.replace(/[\\{}]/g, "\\$&").replace(/\n/g, "\\line ").replace(/\t/g, "\\tab ").replace(/[^\x00-\x7f]/g, (c) => `\\u${c.charCodeAt(0) > 32767 ? c.charCodeAt(0) - 65536 : c.charCodeAt(0)}?`);
  const text = (rs: Run[]) => rs.map((r) => {
    const f = `${r.b ? "\\b" : ""}${r.i ? "\\i" : ""}${r.u || r.href ? "\\ul" : ""}${r.x ? "\\strike" : ""}${r.v === "sup" ? "\\super" : r.v ? "\\sub" : ""}${r.code ? "\\f1" : ""}`;
    const s = `{${f}${f ? " " : ""}${t(r.s)}}`;
    return r.href ? `{\\field{\\*\\fldinst HYPERLINK "${t(r.href)}"}{\\fldrslt ${s}}}` : s;
  }).join("");
  const parts: string[] = [];
  for (const b of d.blocks) {
    if (b.t === "p") parts.push(`\\pard\\sa140${b.quote ? "\\li480\\ri480" : ""}${{ center: "\\qc", right: "\\qr", justify: "\\qj", "": "" }[b.align ?? ""]} ${text(b.runs)}\\par`);
    else if (b.t === "h") parts.push(`\\pard\\s${b.level}\\keepn\\sb${b.level > 1 ? 280 : 360}\\sa100\\outlinelevel${b.level - 1}{\\b\\fs${[36, 30, 26, 24, 22, 22][b.level - 1]} ${text(b.runs)}}\\par`);
    else if (b.t === "li") parts.push(`\\pard\\ilvl${b.depth}\\sa60\\fi-360\\li${360 * (b.depth + 1) + 60}{\\pntext ${b.ordered ? `${b.n}.` : "\\bullet"}\\tab}{\\*\\pn\\${b.ordered ? `pnlvlbody\\pndec\\pnstart${b.n}{\\pntxta.}` : "pnlvlblt{\\pntxtb\\bullet}"}}${text(b.runs)}\\par`);
    else if (b.t === "pre") parts.push(`\\pard\\sa140{\\f1\\fs19 ${t(b.s)}}\\par`);
    else if (b.t === "hr") parts.push("\\pard\\brdrb\\brdrs\\brdrw10\\brsp20\\sa140 \\par");
    else if (b.t === "page") parts.push("\\page");
    else if (b.t === "img") {
      let { data, mime } = b.img;
      if (mime === "image/gif") { data = new Uint8Array(await (await (await draw(new Blob([data as BlobPart], { type: mime }), "gif")).convertToBlob({ type: "image/png" })).arrayBuffer()); mime = "image/png"; }
      const s = fit(b.img), hex: string[] = [];
      for (let i = 0; i < data.length; i += 64) hex.push(Array.from(data.subarray(i, i + 64), (x) => x.toString(16).padStart(2, "0")).join(""));
      parts.push(`\\pard\\sa140{\\pict\\${mime === "image/png" ? "pngblip" : "jpegblip"}\\picwgoal${Math.round(s.w * 20)}\\pichgoal${Math.round(s.h * 20)}\n${hex.join("\n")}}\\par`);
    } else {
      const w = widths(b.rows, 9070);
      for (const [y, r] of b.rows.entries()) {
        let x = 0;
        parts.push(`\\trowd\\trgaph85${b.header && !y ? "\\trhdr" : ""}${w.map((q) => `\\clbrdrt\\brdrs\\brdrw5\\clbrdrl\\brdrs\\brdrw5\\clbrdrb\\brdrs\\brdrw5\\clbrdrr\\brdrs\\brdrw5\\cellx${(x += q)}`).join("")}${r.map((c) => `\\pard\\intbl ${text(b.header && !y ? c.map((q) => ({ ...q, b: true })) : c)}\\cell`).join("")}\\row`);
      }
      parts.push("\\pard\\sa140\\par");
    }
  }
  return blob(`{\\rtf1\\ansi\\ansicpg1252\\uc1\\deff0{\\fonttbl{\\f0\\fswiss Calibri;}{\\f1\\fmodern Consolas;}}{\\stylesheet{\\s0 Normal;}${[1, 2, 3, 4, 5, 6].map((l) => `{\\s${l}\\outlinelevel${l - 1}\\b heading ${l};}`).join("")}}\\paperw11906\\paperh16838\\margl1418\\margr1418\\margt1418\\margb1418\\fs22\n${parts.join("\n")}\n}`, "rtf");
}

/* ---------- HTML and EPUB ---------- */
const h = (rs: Run[], xhtml: boolean) => rs.map((r) => {
  let t = esc(r.s).replace(/\n/g, xhtml ? "<br/>" : "<br>");
  if (r.code) t = `<code>${t}</code>`;
  if (r.v) t = `<${r.v}>${t}</${r.v}>`;
  if (r.x) t = `<s>${t}</s>`;
  if (r.u) t = `<u>${t}</u>`;
  if (r.i) t = `<em>${t}</em>`;
  if (r.b) t = `<strong>${t}</strong>`;
  return r.href ? `<a href="${esc(r.href)}">${t}</a>` : t;
}).join("");
function markup(blocks: Block[], src: (i: Img) => string, xhtml = false): string {
  const out: string[] = [], end = xhtml ? "/>" : ">";
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.t === "p") out.push(b.quote ? `<blockquote><p>${h(b.runs, xhtml)}</p></blockquote>` : `<p${b.align ? ` style="text-align:${b.align}"` : ""}>${h(b.runs, xhtml)}</p>`);
    else if (b.t === "h") out.push(`<h${b.level}>${h(b.runs, xhtml)}</h${b.level}>`);
    else if (b.t === "pre") out.push(`<pre><code>${esc(b.s)}</code></pre>`);
    else if (b.t === "hr") out.push(`<hr${end}`);
    else if (b.t === "img") out.push(`<p><img src="${src(b.img)}" alt="${esc(b.img.alt ?? "")}" width="${Math.round(b.img.w / 0.75)}"${end}</p>`);
    else if (b.t === "table") out.push(`<table>${b.rows.map((r, y) => { const c = b.header && !y ? "th" : "td", t = `<tr>${r.map((x) => `<${c}>${h(x, xhtml)}</${c}>`).join("")}</tr>`; return b.header && !y ? `<thead>${t}</thead><tbody>` : t; }).join("\n")}${b.header ? "</tbody>" : ""}</table>`);
    else if (b.t === "li") {
      const items = [b];
      while (blocks[i + 1]?.t === "li") items.push(blocks[++i] as typeof b);
      const nest = (from: number, depth: number): [string, number] => {
        let k = from, s = "", kind = "";
        while (k < items.length && items[k].depth >= depth) {
          const x = items[k];
          if (x.depth > depth && !kind) { const [t, n] = nest(k, x.depth); s += t; k = n; continue; }
          const want = x.ordered ? "ol" : "ul";
          if (kind !== want) { s += `${kind ? `</${kind}>\n` : ""}<${want}${x.ordered && x.n > 1 ? ` start="${x.n}"` : ""}>\n`; kind = want; }
          let sub = "";
          k++;
          while (k < items.length && items[k].depth > depth) { const [t, n] = nest(k, items[k].depth); sub += t; k = n; }
          s += `<li>${h(x.runs, xhtml)}${sub ? `\n${sub}` : ""}</li>\n`;
        }
        return [s + (kind ? `</${kind}>` : ""), k];
      };
      for (let k = 0; k < items.length; ) { const [t, n] = nest(k, 0); out.push(t); k = Math.max(n, k + 1); }
    }
  }
  return out.join("\n");
}
const CSS = "body{max-width:46rem;margin:2rem auto;padding:0 1rem;font:1rem/1.6 system-ui,sans-serif;color:#1a1a1a;background:#fff}img{max-width:100%;height:auto}table{border-collapse:collapse;margin:1rem 0}th,td{border:1px solid #bbb;padding:.35rem .6rem;text-align:left;vertical-align:top}th{background:#eee}blockquote{margin:1rem 1.5rem;font-style:italic}pre{overflow:auto;padding:.8rem;background:#f4f4f4}";
const base64 = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
const html = (d: Doc, lang: Lang) => blob(`<!doctype html>\n<html lang="${lang}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${esc(d.title)}</title>\n<style>${CSS}</style>\n</head>\n<body>\n${markup(d.blocks, (i) => `data:${i.mime};base64,${base64(i.data)}`)}\n</body>\n</html>\n`, "html");

function epub(d: Doc, lang: Lang) {
  // A chapter for every top heading, or for every page break when there are none.
  const chapters: Block[][] = [[]];
  const top = d.blocks.filter((b) => b.t === "h" && b.level === 1).length > 1 ? 1 : 2;
  for (const b of d.blocks) {
    if ((b.t === "h" && b.level <= top && chapters.at(-1)!.some((x) => x.t !== "h")) || (b.t === "page" && chapters.at(-1)!.length)) chapters.push([]);
    if (b.t !== "page") chapters.at(-1)!.push(b);
  }
  const files: Zippable = {}, pics: string[] = [];
  const src = (i: Img) => { const p = `images/${pics.length + 1}.${EXT[i.mime]}`; pics.push(`<item id="p${pics.length + 1}" href="${p}" media-type="${i.mime}"/>`); files[`OEBPS/${p}`] = [i.data, { level: 0 }]; return p; };
  const page = (title: string, body: string) => strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}"><head><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>${body}</body></html>`);
  const own = chapters.filter((c) => c.length);
  const names = own.map((c, i) => { const x = c.find((b) => b.t === "h"); return (x && x.t === "h" && plain(x.runs).replace(/\s+/g, " ")) || (own.length === 1 ? d.title : `${i + 1}`); });
  own.forEach((c, i) => { files[`OEBPS/c${i + 1}.xhtml`] = page(names[i], markup(c, src, true)); });
  files["OEBPS/nav.xhtml"] = page(d.title, `<nav epub:type="toc"><h1>${lang === "de" ? "Inhalt" : "Contents"}</h1><ol>${names.map((n, i) => `<li><a href="c${i + 1}.xhtml">${esc(n)}</a></li>`).join("")}</ol></nav>`);
  files["OEBPS/toc.ncx"] = strToU8(`${XML}<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head/><docTitle><text>${esc(d.title)}</text></docTitle><navMap>${names.map((n, i) => `<navPoint id="n${i + 1}" playOrder="${i + 1}"><navLabel><text>${esc(n)}</text></navLabel><content src="c${i + 1}.xhtml"/></navPoint>`).join("")}</navMap></ncx>`);
  files["OEBPS/style.css"] = strToU8("img{max-width:100%}table{border-collapse:collapse}th,td{border:1px solid #999;padding:.2em .4em;vertical-align:top}blockquote{font-style:italic}");
  files["OEBPS/content.opf"] = strToU8(`${XML}<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="${lang}"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:${crypto.randomUUID()}</dc:identifier><dc:title>${esc(d.title)}</dc:title><dc:language>${lang}</dc:language><meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/>${own.map((_, i) => `<item id="c${i + 1}" href="c${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join("")}${pics.join("")}</manifest><spine toc="ncx">${own.map((_, i) => `<itemref idref="c${i + 1}"/>`).join("")}</spine></package>`);
  files["META-INF/container.xml"] = strToU8(`${XML}<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
  return blob(zipSync({ mimetype: [strToU8(MIME.epub), { level: 0 }], ...files }), "epub");
}

/* ---------- Markdown and plain text ---------- */
const mdEsc = (s: string) => s.replace(/([\\`*_[\]])/g, "\\$1").replace(/^(\s*)([#>+-]|\d+[.)])(?=\s)/gm, (_, a, b) => `${a}${b.length > 1 ? `${b.slice(0, -1)}\\${b.at(-1)}` : `\\${b}`}`);
const mdText = (rs: Run[], br = "  \n") => rs.map((r) => {
  if (r.code) return `\`${r.s.replace(/`/g, "'")}\``;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.s)!;
  let t = mdEsc(m[2]);
  if (t && r.b && r.i) t = `***${t}***`; else if (t && r.b) t = `**${t}**`; else if (t && r.i) t = `*${t}*`;
  if (t && r.x) t = `~~${t}~~`;
  if (t && r.href) t = `[${t}](${r.href.replace(/[ ()]/g, encodeURIComponent)})`;
  return (m[1] + t + m[3]).replace(/\n/g, br);
}).join("");
function md(d: Doc) {
  const out: string[] = [];
  d.blocks.forEach((b, i) => {
    const tight = b.t === "li" && d.blocks[i - 1]?.t === "li" ? "" : "\n";
    if (b.t === "p") out.push(tight + (b.quote ? mdText(b.runs, "\n").split("\n").map((l) => `> ${l}`).join("\n") : mdText(b.runs)));
    else if (b.t === "h") out.push(`${tight}${"#".repeat(b.level)} ${mdText(b.runs.map((r) => ({ ...r, b: undefined })), " ")}`);
    else if (b.t === "li") out.push(`${tight}${"    ".repeat(b.depth)}${b.ordered ? `${b.n}.` : "-"} ${mdText(b.runs, " ")}`);
    else if (b.t === "pre") out.push(`${tight}\`\`\`\n${b.s}\n\`\`\``);
    else if (b.t === "hr") out.push(`${tight}---`);
    else if (b.t === "img") { if (b.img.alt) out.push(`${tight}*[${mdEsc(b.img.alt)}]*`); d.notes.add("pictures"); }
    else if (b.t === "table") {
      const row = (r: Run[][]) => `| ${r.map((c) => mdText(c, "<br>").replace(/\|/g, "\\|") || " ").join(" | ")} |`;
      out.push(tight + [row(b.rows[0]), `|${" --- |".repeat(b.rows[0].length)}`, ...b.rows.slice(1).map(row)].join("\n"));
    }
  });
  return blob(`${out.join("\n").trim()}\n`, "md");
}
function txt(d: Doc) {
  const out: string[] = [];
  d.blocks.forEach((b, i) => {
    const tight = b.t === "li" && d.blocks[i - 1]?.t === "li" ? "" : "\n";
    if (b.t === "p" || b.t === "h") out.push(tight + plain(b.runs));
    else if (b.t === "li") out.push(`${tight}${"  ".repeat(b.depth)}${b.ordered ? `${b.n}.` : "•"} ${plain(b.runs)}`);
    else if (b.t === "pre") out.push(tight + b.s);
    else if (b.t === "table") out.push(tight + b.rows.map((r) => r.map((c) => plain(c).replace(/\n/g, " ")).join("\t")).join("\n"));
    else if (b.t === "img") d.notes.add("pictures");
  });
  return blob(`${out.join("\n").trim()}\n`, "txt");
}

export async function writeDoc(d: Doc, to: Target, lang: Lang): Promise<Blob> {
  if (to === "docx") return docx(d, lang);
  if (to === "odt") return odt(d, lang);
  if (to === "rtf") return rtf(d);
  if (to === "html") return html(d, lang);
  if (to === "epub") return epub(d, lang);
  if (to === "md") return md(d);
  if (to === "txt") return txt(d);
  return (await import("./write-pdf")).writePdf(d, lang);
}
