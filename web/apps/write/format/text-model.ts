import type { Model, Para } from "./model";

/** Text from the editor: Markdown headings count as headings. */
export function fromText(text: string): Model {
  let where = "";
  const paras = text.split(/\n/).filter((l) => l.trim()).map((l): Para => {
    const h = /^(#{1,6})\s+(.*)$/.exec(l);
    if (h) where = h[2].trim();
    return { kind: h ? "heading" : "body", level: h?.[1].length, text: h ? h[2] : l, where, runs: [], line: null, align: null };
  });
  if (paras.some((p) => /^(?:inhaltsverzeichnis|table of contents|contents)$/i.test(p.text.trim()))) paras.push({ kind: "toc", text: "", where: "", runs: [], line: null, align: null });
  return { from: "text", paras, pages: [], numbers: null, hyphen: null, count: null };
}
