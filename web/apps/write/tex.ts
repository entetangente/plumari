import { mathjax } from "@mathjax/src/js/mathjax.js";
import { TeX } from "@mathjax/src/js/input/tex.js";
import TexError from "@mathjax/src/js/input/tex/TexError.js";
import { SVG } from "@mathjax/src/js/output/svg.js";
import { liteAdaptor } from "@mathjax/src/js/adaptors/liteAdaptor.js";
import { RegisterHTMLHandler } from "@mathjax/src/js/handlers/html.js";
import { SerializedMmlVisitor } from "@mathjax/src/js/core/MmlTree/SerializedMmlVisitor.js";
import type { MmlNode } from "@mathjax/src/js/core/MmlTree/MmlNode.js";
import { STATE } from "@mathjax/src/js/core/MathItem.js";
import "@mathjax/src/js/input/tex/base/BaseConfiguration.js";
import "@mathjax/src/js/input/tex/ams/AmsConfiguration.js";
import "@mathjax/src/js/input/tex/amscd/AmsCdConfiguration.js";
import "@mathjax/src/js/input/tex/boldsymbol/BoldsymbolConfiguration.js";
import "@mathjax/src/js/input/tex/braket/BraketConfiguration.js";
import "@mathjax/src/js/input/tex/cancel/CancelConfiguration.js";
import "@mathjax/src/js/input/tex/cases/CasesConfiguration.js";
import "@mathjax/src/js/input/tex/centernot/CenternotConfiguration.js";
import "@mathjax/src/js/input/tex/color/ColorConfiguration.js";
import "@mathjax/src/js/input/tex/enclose/EncloseConfiguration.js";
import "@mathjax/src/js/input/tex/extpfeil/ExtpfeilConfiguration.js";
import "@mathjax/src/js/input/tex/gensymb/GensymbConfiguration.js";
import "@mathjax/src/js/input/tex/mathtools/MathtoolsConfiguration.js";
import { MhchemReplacements } from "@mathjax/src/js/input/tex/mhchem/MhchemConfiguration.js";
import "@mathjax/src/js/input/tex/newcommand/NewcommandConfiguration.js";
import "@mathjax/src/js/input/tex/textcomp/TextcompConfiguration.js";
import "@mathjax/src/js/input/tex/units/UnitsConfiguration.js";
import "@mathjax/src/js/input/tex/upgreek/UpgreekConfiguration.js";

/**
 * LaTeX formulas, set by MathJax on this device. Loaded only when a formula is on screen.
 * Packages that can point to other places (html, require, bbox styles) are left out on purpose.
 */
const PACKAGES = ["base", "ams", "amscd", "boldsymbol", "braket", "cancel", "cases", "centernot", "color", "enclose", "extpfeil", "gensymb", "mathtools", "mhchem", "newcommand", "textcomp", "units", "upgreek"];

/** Rarer characters come in pieces, each loaded when a formula needs it. Anything else falls back to the system font. */
const PIECES: Record<string, () => Promise<unknown>> = {
  accents: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/accents.js"),
  "accents-b-i": () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/accents-b-i.js"),
  arrows: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/arrows.js"),
  calligraphic: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/calligraphic.js"),
  "double-struck": () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/double-struck.js"),
  fraktur: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/fraktur.js"),
  latin: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/latin.js"),
  "latin-b": () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/latin-b.js"),
  "latin-i": () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/latin-i.js"),
  marrows: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/marrows.js"),
  math: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/math.js"),
  monospace: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/monospace.js"),
  mshapes: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/mshapes.js"),
  "sans-serif": () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/sans-serif.js"),
  "sans-serif-r": () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/sans-serif-r.js"),
  script: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/script.js"),
  shapes: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/shapes.js"),
  symbols: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/symbols.js"),
  "symbols-b-i": () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/symbols-b-i.js"),
  variants: () => import("@mathjax/mathjax-newcm-font/js/svg/dynamic/variants.js"),
};
mathjax.asyncLoad = (name: string) => PIECES[/([^/]+?)(?:\.js)?$/.exec(name)?.[1] ?? ""]?.() ?? Promise.resolve();

// Arrows for reactions as ordinary characters. MathJax would use a font of its own, whose characters mean nothing in Word.
const ARROWS = MhchemReplacements as Map<string, RegExp>;
ARROWS.clear();
for (const [name, to] of [["longrightleftharpoons", "\\rightleftharpoons"], ["longRightleftharpoons", "\\mathrel{\u2942}"], ["longLeftrightharpoons", "\\mathrel{\u2944}"], ["longleftrightarrows", "\\leftrightarrows"], ["tripledash", "{\\cdot}{\\cdot}{\\cdot}"]]) ARROWS.set(to, new RegExp(`\\\\${name}(?![a-zA-Z])`, "g"));

const adaptor = liteAdaptor();
RegisterHTMLHandler(adaptor);
const output = new SVG({ fontCache: "none", displayOverflow: "overflow", linebreaks: { inline: false } });

export type Tex = {
  /** complete, self-contained SVG in the colour of the text around it */
  svg: string;
  /** size in units of the font size, depth below the line included */
  width: number;
  height: number;
  mathml: string;
  tree: MmlNode;
};
export class TexProblem extends Error {
  constructor(public id: string, message: string, public what = "") {
    super(message);
  }
}

/** One formula. Every call starts afresh, so a \newcommand in one formula does not leak into the next. */
export async function typeset(tex: string, display = true): Promise<Tex> {
  const src = bare(tex);
  const doc = () =>
    mathjax.document("", {
      InputJax: new TeX({ packages: PACKAGES, maxMacros: 1000, maxBuffer: 20 * 1024, formatError: (_: unknown, e: Error) => { throw e; } }),
      OutputJax: output,
    });
  try {
    const tree: MmlNode = await doc().convertPromise(src, { display, end: STATE.CONVERT });
    const box = await doc().convertPromise(src, { display, em: 16, ex: 8 });
    const raw = adaptor.innerHTML(box);
    const svg = standalone(raw.slice(raw.indexOf("<svg"), raw.lastIndexOf("</svg>") + 6), src);
    const [, , w, h] = (/viewBox="([^"]+)"/.exec(svg)?.[1] ?? "0 0 1 1").split(" ").map(Number);
    const mathml = new SerializedMmlVisitor().visitTree(tree).replace(/ (?:data-[\w-]+|class)="[^"]*"/g, "").replace(/>\s+</g, "><");
    return { svg, width: w / 1000, height: h / 1000, mathml, tree };
  } catch (e) {
    if (e instanceof TexError) throw new TexProblem(e.id, e.message, /\\(?:[a-zA-Z]+|.)|\{[^}]+\}/.exec(e.message)?.[0] ?? "");
    throw e;
  }
}

const attr = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** MathJax draws table lines with a style sheet. A picture has to bring everything along itself. */
function standalone(svg: string, label: string) {
  return svg
    .replace(/<(line|rect)([^>]*?data-(?:line|frame)=[^>]*)>/g, (_, tag, rest) => `<${tag} fill="none" stroke-width="70"${/mjx-dashed/.test(rest) ? ' stroke-dasharray="140"' : /mjx-dotted/.test(rest) ? ' stroke-linecap="round" stroke-dasharray="0,140"' : ""}${rest}>`)
    .replace(/ (?:data-[\w-]+|focusable|role|aria-[\w-]+|class)="[^"]*"/g, "")
    .replace(/^<svg/, `<svg role="img" aria-label="${attr(label)}"`);
}

/** Without the marks that say "formula" in a document: $…$, $$…$$, \(…\), \[…\]. */
export function bare(tex: string) {
  const t = tex.trim();
  for (const [a, b] of [["$$", "$$"], ["\\[", "\\]"], ["\\(", "\\)"], ["$", "$"]])
    if (t.length > a.length + b.length && t.startsWith(a) && t.endsWith(b) && !t.slice(a.length, -b.length).includes(a)) return t.slice(a.length, -b.length).trim();
  return t;
}
