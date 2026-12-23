import type { MmlNode } from "@mathjax/src/js/core/MmlTree/MmlNode.js";
import { wordFile, wordText } from "@/apps/table/docx";

/** From the formula tree of MathJax to Word's own equation format, so that the formula can be edited in Word. */

type Kind = "atom" | "op" | "relation" | "open" | "close" | "space" | "break" | "apply" | "big";
/** One piece in a row. `sub` and `sup` are kept apart for big operators, which take what follows into themselves. */
type Item = { x: string; kind: Kind; /** lim, max and the like, with what they belong to */ fn?: boolean; big?: { chr: string; sub: string; sup: string; under: boolean } };

const BIG = /^[∑∏∐∫∬∭∮∯∰⋂⋃⋀⋁⨀⨁⨂⨄⨆⨅]$/;
const RELATION = /^[=<>≤≥≠≈≡∼≃≅∝∈∉⊂⊆⊃⊇→←↔⇒⇐⇔⟶⟵⟹⟺↦⇌:,;]$/;
/** Accents as Word knows them: combining characters. */
const ACCENTS: Record<string, string> = { "^": "\u0302", "ˆ": "\u0302", "~": "\u0303", "˜": "\u0303", "¯": "\u0305", "ˉ": "\u0305", "→": "\u20d7", "⃗": "\u20d7", "˙": "\u0307", "¨": "\u0308", "⃛": "\u20db", "⋯": "\u20db", "ˇ": "\u030c", "˘": "\u0306", "´": "\u0301", "ˊ": "\u0301", "`": "\u0300", "ˋ": "\u0300", "˚": "\u030a", "←": "\u20d6", "↔": "\u20e1" };
const LINE = /^[―‾_̲̅]$/;
const COLORS: Record<string, string> = { black: "000000", red: "FF0000", green: "008000", blue: "0000FF", orange: "FFA500", purple: "800080", gray: "808080", grey: "808080", brown: "A52A2A", teal: "008080", magenta: "FF00FF", cyan: "00FFFF" };

const get = (n: MmlNode, name: string) => n.attributes?.get(name);
const kids = (n: MmlNode) => n.childNodes.filter((c): c is MmlNode => !!c);
const textOf = (n: MmlNode): string => (n.isKind("text") ? (n as unknown as { getText(): string }).getText() : kids(n).map(textOf).join(""));
const val = (tag: string, v: string) => `<m:${tag} m:val="${wordText(v).replace(/"/g, "&quot;")}"/>`;

function run(text: string, variant = "normal", color?: unknown, plain = false) {
  const scr = /double/.test(variant) ? "double-struck" : /calligraphic|script/.test(variant) ? "script" : /fraktur/.test(variant) ? "fraktur" : /sans/.test(variant) ? "sans-serif" : /mono/.test(variant) ? "monospace" : "";
  const bold = /bold/.test(variant);
  const italic = /italic|mathit/.test(variant);
  const pr = plain ? "<m:nor/>" : `${text.includes("&") ? "<m:lit/>" : ""}${scr ? val("scr", scr) : ""}${bold || !italic ? val("sty", bold ? (italic ? "bi" : "b") : "p") : ""}`;
  const hex = typeof color !== "string" ? "" : (/^#([0-9a-f]{6})$/i.exec(color)?.[1] ?? COLORS[color.toLowerCase()] ?? "");
  return `<m:r>${pr ? `<m:rPr>${pr}</m:rPr>` : ""}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/>${plain && bold ? "<w:b/>" : ""}${plain && italic ? "<w:i/>" : ""}${hex ? `<w:color w:val="${hex}"/>` : ""}</w:rPr><m:t xml:space="preserve">${wordText(text)}</m:t></m:r>`;
}
/** Word shows an empty place as a dotted box, a character without width does not. */
const box = (tag: string, x: string) => `<m:${tag}>${x || run("\u200b")}</m:${tag}>`;

/** Nothing to see: empty, or only there to keep space free. */
const blank = (n: MmlNode): boolean => n.isKind("mphantom") || n.isKind("mspace") || (!n.isToken && kids(n).every(blank)) || (n.isToken && !textOf(n));
/** Through wrappers with a single child to what is really there. */
function core(n: MmlNode): MmlNode {
  const c = kids(n).filter((x) => !blank(x));
  return !n.isToken && c.length === 1 && /^(TeXAtom|mrow|inferredMrow|mstyle|mpadded)$/.test(n.kind) ? core(c[0]) : n;
}
const all = (n: MmlNode) => row(items(n));

function space(n: MmlNode): Item[] {
  if (get(n, "linebreak") === "newline") return [{ x: "", kind: "break" }];
  const w = String(get(n, "width") ?? "0");
  const em = parseFloat(w) * (/mu/.test(w) ? 1 / 18 : /ex/.test(w) ? 0.43 : /px/.test(w) ? 1 / 16 : /pt/.test(w) ? 0.1 : 1);
  if (!(em > 0.05)) return [];
  const n1 = Math.floor(em + 0.05);
  const r = em - n1;
  const s = "\u2003".repeat(Math.min(20, n1)) + (r > 0.4 ? "\u2002" : r > 0.25 ? "\u2004" : r > 0.2 ? "\u2005" : r > 0.1 ? "\u2006" : "");
  return [{ x: run(s), kind: "space" }];
}

/** What a node is in a row. Wrappers without a meaning of their own dissolve. */
function items(n: MmlNode): Item[] {
  const c = kids(n);
  const atom = (x: string): Item[] => [{ x, kind: "atom" }];
  switch (n.kind) {
    case "mi": case "mn": case "mtext": case "ms": {
      const t = textOf(n);
      return t ? atom(run(t, String(get(n, "mathvariant") ?? "normal"), get(n, "mathcolor"), n.kind === "mtext")) : [];
    }
    case "mo": {
      const t = textOf(n);
      if (t === "\u2061") return [{ x: "", kind: "apply" }];
      if (!t || /^[\u2062-\u2064]$/.test(t)) return [];
      if (BIG.test(t)) return [{ x: run(t), kind: "big", big: { chr: t, sub: "", sup: "", under: false } }];
      const kind: Kind = n.texClass === 4 ? "open" : n.texClass === 5 ? "close" : RELATION.test(t) || n.texClass === 3 ? "relation" : /^\p{L}+$/u.test(t) ? "atom" : "op";
      return [{ x: run(t, String(get(n, "mathvariant") ?? "normal"), get(n, "mathcolor")), kind }];
    }
    case "mspace":
      return space(n);
    case "mphantom": {
      const x = c.map(all).join("");
      return x ? atom(`<m:phant><m:phantPr>${val("show", "0")}</m:phantPr>${box("e", x)}</m:phant>`) : [];
    }
    case "mpadded":
      return blank(n) && parseFloat(String(get(n, "width") ?? "1")) === 0 ? [] : c.flatMap(items);
    case "mfrac": {
      const type = parseFloat(String(get(n, "linethickness") ?? "1")) === 0 ? "noBar" : get(n, "bevelled") ? "skw" : "";
      return atom(`<m:f>${type ? `<m:fPr>${val("type", type)}</m:fPr>` : ""}${box("num", all(c[0]))}${box("den", all(c[1]))}</m:f>`);
    }
    case "msqrt":
      return atom(`<m:rad><m:radPr>${val("degHide", "1")}</m:radPr><m:deg/>${box("e", c.map(all).join(""))}</m:rad>`);
    case "mroot":
      return atom(`<m:rad>${box("deg", all(c[1]))}${box("e", all(c[0]))}</m:rad>`);
    case "msub": return script(n, c[0], c[1]);
    case "msup": return script(n, c[0], undefined, c[1]);
    case "msubsup": return script(n, c[0], c[1], c[2]);
    case "munder": return stack(n, c[0], c[1]);
    case "mover": return stack(n, c[0], undefined, c[1]);
    case "munderover": return stack(n, c[0], c[1], c[2]);
    case "mtable": return atom(table(n));
    case "menclose": {
      const how = String(get(n, "notation") ?? "").split(/\s+/);
      const e = box("e", c.map(all).join(""));
      const sides = ["top", "bottom", "left", "right"].filter((s) => how.includes("box") || how.includes(s));
      const strikes = [["updiagonalstrike", "strikeBLTR"], ["downdiagonalstrike", "strikeTLBR"], ["horizontalstrike", "strikeH"], ["verticalstrike", "strikeV"]].filter(([a]) => how.some((x) => x.startsWith(a)));
      if (!sides.length && !strikes.length) return c.flatMap(items);
      const hide = [["top", "hideTop"], ["bottom", "hideBot"], ["left", "hideLeft"], ["right", "hideRight"]].filter(([s]) => !sides.includes(s));
      return atom(`<m:borderBox><m:borderBoxPr>${[...hide, ...["strikeH", "strikeV", "strikeBLTR", "strikeTLBR"].filter((s) => strikes.some((x) => x[1] === s)).map((s) => ["", s])].map(([, t]) => val(t, "1")).join("")}</m:borderBoxPr>${e}</m:borderBox>`);
    }
    case "annotation": case "annotation-xml":
      return [];
    default: {
      // Brackets that grow with what they hold.
      const [a, z] = [c[0], c.at(-1)];
      if (c.length > 1 && a && z && fence(a, 4) && fence(z, 5)) {
        const inner = c.slice(1, -1);
        return atom(`<m:d><m:dPr>${val("begChr", textOf(a))}${val("endChr", textOf(z))}</m:dPr>${box("e", row(inner.flatMap(items)))}</m:d>`);
      }
      return c.flatMap(items);
    }
  }
}
const fence = (n: MmlNode, texClass: number) => { const m = core(n); return (m.isKind("mo") && (m.texClass === texClass || n.texClass === texClass)) || (n.isKind("mo") && !textOf(n)); };

const scripts = (e: string, sub: string, sup: string) =>
  sub && sup ? `<m:sSubSup>${box("e", e)}<m:sub>${sub}</m:sub><m:sup>${sup}</m:sup></m:sSubSup>` : sub ? `<m:sSub>${box("e", e)}<m:sub>${sub}</m:sub></m:sSub>` : sup ? `<m:sSup>${box("e", e)}<m:sup>${sup}</m:sup></m:sSup>` : e;

/** Marks scripts without a base of their own. They join the piece before them (H₂O) or after them (¹⁴C) in row(). */
const LOOSE = "\u0000";
function script(n: MmlNode, base: MmlNode, sub?: MmlNode, sup?: MmlNode): Item[] {
  const b = sub && !blank(sub) ? all(sub) : "";
  const p = sup && !blank(sup) ? all(sup) : "";
  const m = core(base);
  if (m.isKind("mo") && BIG.test(textOf(m))) return [{ x: scripts(run(textOf(m)), b, p), kind: "big", big: { chr: textOf(m), sub: b, sup: p, under: false } }];
  if (blank(base)) return b || p ? [{ x: `${LOOSE}${b}${LOOSE}${p}`, kind: "atom" }] : [];
  return [{ x: scripts(all(base), b, p), kind: "atom" }];
}

function stack(n: MmlNode, base: MmlNode, under?: MmlNode, over?: MmlNode): Item[] {
  const m = core(base);
  const t = m.isKind("mo") ? textOf(m) : "";
  // In running text the limits of a sum or lim stand beside it, not above and below.
  const beside = !!get(m, "movablelimits") && !get(m, "displaystyle");
  if (BIG.test(t)) {
    const [b, p] = [under ? all(under) : "", over ? all(over) : ""];
    return [{ x: scripts(run(t), b, p), kind: "big", big: { chr: t, sub: b, sup: p, under: !beside } }];
  }
  if (beside) return script(n, base, under, over);
  let x = all(base);
  const put = (part: MmlNode, top: boolean) => {
    const q = core(part);
    const s = q.isKind("mo") ? textOf(q) : "";
    const accent = top ? get(n, "accent") || get(q, "accent") : get(n, "accentunder") || get(q, "accent");
    if (LINE.test(s) || (!top && accent && /^[¯ˉ]$/.test(s))) x = `<m:bar><m:barPr>${val("pos", top ? "top" : "bot")}</m:barPr>${box("e", x)}</m:bar>`;
    else if (/^[⏞⏟⎴⎵⏜⏝]$/.test(s)) x = `<m:groupChr><m:groupChrPr>${val("chr", s)}${val("pos", top ? "top" : "bot")}${val("vertJc", top ? "bot" : "top")}</m:groupChrPr>${box("e", x)}</m:groupChr>`;
    else if (top && ACCENTS[s] && (accent || s !== "→")) x = `<m:acc><m:accPr>${val("chr", ACCENTS[s])}</m:accPr>${box("e", x)}</m:acc>`;
    else if (!blank(part)) x = `<m:${top ? "limUpp" : "limLow"}>${box("e", x)}<m:lim>${all(part)}</m:lim></m:${top ? "limUpp" : "limLow"}>`;
  };
  // An arrow that grows with the words on it: the words carry the arrow, not the other way round.
  const arrow = t && /^[←-⇿⟰-⟿⥂⥄]$/.test(t) && get(m, "stretchy");
  if (arrow && over && !blank(over)) {
    x = `<m:groupChr><m:groupChrPr>${val("chr", t)}${val("pos", "bot")}${val("vertJc", "top")}</m:groupChrPr>${box("e", all(over))}</m:groupChr>`;
    if (under) put(under, false);
    return [{ x, kind: "relation" }];
  }
  if (under) put(under, false);
  if (over) put(over, true);
  return [{ x, kind: t && !/^\p{L}/u.test(t) ? "relation" : "atom", fn: /^\p{L}{2,}/u.test(t || (m.isKind("mi") ? textOf(m) : "")) }];
}

function table(n: MmlNode) {
  const rows = kids(n).map((r) => {
    const cells = kids(r);
    const label = r.isKind("mlabeledtr") ? cells.shift() : undefined;
    return { cells, label };
  });
  const cols = Math.max(1, ...rows.map((r) => r.cells.length));
  const align = String(get(n, "columnalign") ?? "center").split(/\s+/);
  const side = (i: number) => align[Math.min(i, align.length - 1)] ?? "center";
  // Lines aligned at a sign, as in align and split.
  const lines = side(0) === "right" && align.every((a, i) => a === (i % 2 ? "left" : "right"));
  const tag = (l?: MmlNode) => (l ? `${run("\u2003\u2003")}${all(l)}` : "");
  if (lines || cols === 1) return `<m:eqArr>${rows.map((r) => box("e", r.cells.map((c) => all(c)).join('<m:r><m:t>&amp;</m:t></m:r>') + tag(r.label))).join("")}</m:eqArr>`;
  const mcs = Array.from({ length: cols }, (_, i) => `<m:mc><m:mcPr>${val("count", "1")}${val("mcJc", side(i))}</m:mcPr></m:mc>`).join("");
  return `<m:m><m:mPr><m:mcs>${mcs}</m:mcs></m:mPr>${rows.map((r) => `<m:mr>${Array.from({ length: cols }, (_, i) => box("e", (r.cells[i] ? all(r.cells[i]) : "") + (i === cols - 1 ? tag(r.label) : ""))).join("")}</m:mr>`).join("")}</m:m>`;
}

function join(list: Item[]): Item[] {
  const out: Item[] = [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it.x.startsWith(LOOSE)) { out.push(it); continue; }
    const [, sub, sup] = it.x.split(LOOSE);
    const prev = out.at(-1);
    if (prev && (prev.kind === "atom" || prev.kind === "close")) { out[out.length - 1] = { x: scripts(prev.x, sub, sup), kind: "atom" }; continue; }
    let k = i + 1;
    while (list[k]?.kind === "space") k++;
    const next = list[k];
    if (next?.kind === "atom" && !next.x.startsWith(LOOSE)) { out.push({ x: `<m:sPre>${box("sub", sub)}${box("sup", sup)}${box("e", next.x)}</m:sPre>`, kind: "atom" }); i = k; }
    else out.push({ x: scripts("", sub, sup), kind: "atom" });
  }
  return out;
}

/** The end of what a function or a sum reaches: one bracket or the pieces up to the next sign. */
function reach(list: Item[], from: number, whole: boolean) {
  let i = from;
  let depth = 0;
  for (; i < list.length; i++) {
    const k = list[i].kind;
    if (k === "open") depth++;
    else if (k === "close" && --depth < 0) break;
    if (depth) continue;
    if (k === "break" || k === "relation" || (k === "op" && i > from)) break;
    if (!whole && k !== "space") return i + 1;
  }
  return i;
}

function row(raw: Item[]): string {
  const list = join(raw);
  let x = "";
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (it.big) {
      const end = reach(list, i + 1, true);
      const rest = row(list.slice(i + 1, end));
      const { chr, sub, sup, under } = it.big;
      if (rest) {
        x += `<m:nary><m:naryPr>${val("chr", chr)}${val("limLoc", under ? "undOvr" : "subSup")}${sub ? "" : val("subHide", "1")}${sup ? "" : val("supHide", "1")}</m:naryPr><m:sub>${sub}</m:sub><m:sup>${sup}</m:sup><m:e>${rest}</m:e></m:nary>`;
        i = end - 1;
      } else x += it.x;
    } else if (it.fn || list[i + 1]?.kind === "apply") {
      const from = list[i + 1]?.kind === "apply" ? i + 2 : i + 1;
      const end = reach(list, from, false);
      const rest = row(list.slice(from, end));
      x += rest ? `<m:func><m:fName>${it.x}</m:fName><m:e>${rest}</m:e></m:func>` : it.x;
      i = Math.max(from, end) - 1;
    } else if (it.kind !== "apply") x += it.x;
  }
  return x;
}

/** The lines of a formula, each as one equation. */
export function toOmml(tree: MmlNode): string[] {
  const out: Item[][] = [[]];
  for (const it of items(tree)) if (it.kind === "break") out.push([]); else out.at(-1)!.push(it);
  return out.map(row).filter(Boolean).map((x) => `<m:oMath>${x}</m:oMath>`);
}

export const formulaDocx = (tree: MmlNode, lang: string) => wordFile(`${toOmml(tree).map((x) => `<w:p><m:oMathPara>${x}</m:oMathPara></w:p>`).join("")}<w:p/>`, { lang, size: 24 });
