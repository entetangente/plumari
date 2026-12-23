import { strToU8, zipSync } from "fflate";
import { column, type Grid } from "./lib";

/** A table as a Word file: real table with lines, a head that repeats on every page, numbers to the right. */
export function toDocx(g: Grid, header: boolean, lang = "en"): Blob {
  const cols = g[0]?.length ?? 0;
  // Word refuses files with control characters.
  const x = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const wide = cols > 6;
  // A4 in twentieths of a point, 2 cm margins.
  const [pw, ph] = wide ? [16838, 11906] : [11906, 16838];
  const room = pw - 2 * 1134;
  const body = header ? g.slice(1) : g;
  // Long texts get more room than numbers; no column gets so narrow that every word breaks.
  const want = (g[0] ?? []).map((_, i) => {
    const len = g.map((r) => r[i]?.length ?? 0);
    const word = Math.max(0, ...g.map((r) => Math.max(0, ...(r[i] ?? "").split(/\s+/).map((w) => w.length))));
    return Math.max(4, Math.min(word, 18), Math.min(46, Math.max(0, ...len)));
  });
  const sum = want.reduce((a, b) => a + b, 0) || 1;
  const w = want.map((n) => Math.floor((n / sum) * room));
  const right = (g[0] ?? []).map((_, i) => ["integer", "number"].includes(column(body.map((r) => r[i] ?? ""), lang).kind));
  const run = (s: string, bold: boolean) =>
    s.split(/\r?\n/).map((t, i) => `<w:r>${bold ? "<w:rPr><w:b/></w:rPr>" : ""}${i ? "<w:br/>" : ""}<w:t xml:space="preserve">${x(t)}</w:t></w:r>`).join("");
  const rows = g
    .map((r, y) => {
      const head = header && y === 0;
      return `<w:tr><w:trPr><w:cantSplit/>${head ? "<w:tblHeader/>" : ""}</w:trPr>${r
        .map((c, i) => `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="EDEDF2"/>' : ""}</w:tcPr><w:p><w:pPr><w:spacing w:before="40" w:after="40"/>${right[i] ? '<w:jc w:val="right"/>' : ""}</w:pPr>${c ? run(c, head) : ""}</w:p></w:tc>`)
        .join("")}</w:tr>`;
    })
    .join("");
  const line = (n: string) => `<w:${n} w:val="single" w:sz="4" w:space="0" w:color="8A8A94"/>`;
  const table = cols
    ? `<w:tbl><w:tblPr><w:tblW w:w="${w.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(line).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="85" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${w.map((n) => `<w:gridCol w:w="${n}"/>`).join("")}</w:tblGrid>${rows}</w:tbl>`
    : "";
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files: Record<string, string> = {
    "[Content_Types].xml": `${xml}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    "_rels/.rels": `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `${xml}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "word/styles.xml": `${xml}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="${wide ? 18 : 21}"/><w:lang w:val="${lang === "de" ? "de-DE" : "en-GB"}"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`,
    // Word needs a paragraph after a table.
    "word/document.xml": `${xml}<w:document ${W}><w:body>${table}<w:p/><w:sectPr><w:pgSz w:w="${pw}" w:h="${ph}"${wide ? ' w:orient="landscape"' : ""}/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  };
  const zip = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
  return new Blob([zip as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}
