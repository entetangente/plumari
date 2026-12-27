import type { Rules } from "./rules";

/** What fixed patterns read from a sentence about the file, in few words, so that people can see a mistake. */
export function sayRules(r: Rules, lang: "de" | "en"): string {
  const de = lang === "de";
  const look = (x: { size: string; line: string }) => [x.size && `${x.size} pt`, x.line && (de ? `Zeilenabstand ${x.line}` : `line spacing ${x.line}`)].filter(Boolean).join(", ");
  const m = r.margins, h = r.headings, l = r.length;
  const sides = de ? { top: "oben", bottom: "unten", left: "links", right: "rechts" } : { top: "top", bottom: "bottom", left: "left", right: "right" };
  const units = de ? { pages: "Seiten", words: "Wörter", chars: "Zeichen" } : { pages: "pages", words: "words", chars: "characters" };
  return [
    r.fonts && `${de ? "Schrift" : "Font"} ${r.fonts.map((f) => [f.name, f.size && `${f.size} pt`].filter(Boolean).join(" ")).join(de ? " oder " : " or ")}`,
    r.line && `${de ? "Zeilenabstand" : "Line spacing"} ${r.line}`,
    r.align && (r.align === "justify" ? (de ? "Blocksatz" : "Justified text") : de ? "Text linksbündig" : "Text aligned left"),
    r.hyphen && (de ? "Silbentrennung eingeschaltet" : "Hyphenation switched on"),
    m && `${de ? "Seitenränder" : "Margins"} ${m.least ? (de ? "mindestens " : "at least ") : ""}${(["top", "bottom", "left", "right"] as const).filter((k) => m[k]).map((k) => `${sides[k]} ${m[k]} cm`).join(", ")}`,
    r.paper && `${de ? "Papierformat" : "Paper size"} ${r.paper === "a4" ? "A4" : "US Letter"}`,
    r.pageNumbers && `${de ? "Seitenzahlen" : "Page numbers"}${{ any: "", center: de ? " mittig" : " centred", right: de ? " rechts" : " on the right" }[r.pageNumbers]}`,
    h && `${de ? "Überschriften" : "Headings"} ${([1, 2, 3] as const).filter((n) => h[`h${n}`]).map((n) => `${de ? "Ebene" : "level"} ${n}: ${h[`h${n}`]} pt`).join(", ")}`,
    r.foot && `${de ? "Fußnoten" : "Footnotes"} ${look(r.foot)}`,
    r.quote && `${de ? "Eingerückte Zitate" : "Indented quotations"} ${look(r.quote)}`,
    l && `${de ? "Umfang" : "Length"} ${[l.min && `${de ? "mindestens" : "at least"} ${l.min}`, l.max && `${de ? "höchstens" : "at most"} ${l.max}`].filter(Boolean).join(", ")} ${units[l.unit]}`,
    r.toc && (de ? "Inhaltsverzeichnis vorhanden" : "Table of contents present"),
    r.parts && `${de ? "Teile vorhanden" : "Parts present"}: ${r.parts}`,
    r.quotes && (de ? `${r.quotes === "de" ? "Deutsche" : "Englische"} Anführungszeichen` : `${r.quotes === "de" ? "German" : "English"} quotation marks`),
    r.spaces && (de ? "Keine doppelten Leerzeichen" : "No double spaces"),
  ].filter(Boolean).join(". ") + ".";
}
