/** Vector app logic: clean SVGs, list and swap their colours, and turn them into code. Parsed with DOMParser, never inserted into the page. */
export type Opts = { comments: boolean; meta: boolean; prec: number; ws: boolean; dims: boolean; ids: boolean };
const EDITOR_NS = /inkscape|sodipodi|sketch|adobe|illustrator|figma|serif|xmlns:(x|i|graph|a)=/i;

export function optimize(src: string, o: Opts): { svg: string; error?: string } {
  const doc = new DOMParser().parseFromString(src, "image/svg+xml");
  const root = doc.documentElement;
  if (root.nodeName !== "svg" || doc.querySelector("parsererror")) return { svg: "", error: "parse" };
  // Scripts and event handlers never belong in an image.
  root.querySelectorAll("script, foreignObject").forEach((n) => n.remove());
  const walk = (el: Element) => {
    for (const a of [...el.attributes]) {
      if (/^on/i.test(a.name) || (/href$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name);
      else if (o.meta && (EDITOR_NS.test(a.name) || /^(inkscape|sodipodi|sketch|serif|data-name):?/i.test(a.name) || a.name === "xml:space" || a.name === "enable-background")) el.removeAttribute(a.name);
      else if (o.prec >= 0 && /^(d|points|viewBox|x|y|x1|x2|y1|y2|cx|cy|r|rx|ry|width|height|transform|stroke-width|offset|font-size)$/.test(a.name)) el.setAttribute(a.name, a.name === "d" ? roundPath(a.value, o.prec) : round(a.value, FINER.test(a.name) ? o.prec + 3 : o.prec));
    }
    if (o.ids && el.id && !src.includes(`#${el.id}`) && !new RegExp(`(?:aria-[a-z]+|begin|end|for)\\s*=\\s*["'][^"']*${el.id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(src)) el.removeAttribute("id");
    for (const c of [...el.children]) walk(c);
  };
  if (o.meta) root.querySelectorAll("metadata, title:not(:first-child), desc, sodipodi\\:namedview").forEach((n) => n.remove());
  if (o.meta) [...root.querySelectorAll("*")].filter((n) => /^(sodipodi|inkscape|sketch):/i.test(n.nodeName)).forEach((n) => n.remove());
  walk(root);
  // Empty groups and defs carry nothing.
  for (let pass = 0; pass < 3; pass++) root.querySelectorAll("g:empty, defs:empty").forEach((n) => n.remove());
  if (o.dims && root.getAttribute("viewBox")) {
    root.removeAttribute("width");
    root.removeAttribute("height");
  }
  let out = new XMLSerializer().serializeToString(root);
  if (o.comments) out = out.replace(/<!--[\s\S]*?-->/g, "");
  // Between words of a text, a space is content.
  if (o.ws) out = (root.querySelector("text") ? out : out.replace(/>\s+</g, "><")).replace(/\s{2,}/g, " ").trim();
  return { svg: out };
}

/** Scales, frames and gradient positions are small numbers with a large effect. */
const FINER = /^(transform|viewBox|offset)$/;
const short = (n: number, p: number) => {
  const x = +n.toFixed(p);
  return String(x === 0 ? 0 : x).replace(/^(-?)0\./, "$1.");
};
const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i;
function round(v: string, p: number) {
  return v.replace(new RegExp(NUMBER, "gi"), (n, at: number) => (/[#\w]/.test(v[at - 1] ?? "") ? n : short(+n, p)));
}
const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
/**
 * Path data may run together: "1.04.5" is two numbers and "a1 1 0 01.5.5" holds two flags. So it is
 * read number by number and written with a separator wherever one is needed. Anything unusual stays as it is.
 */
export function roundPath(d: string, p: number) {
  let i = 0, out = "", cmd = "";
  const skip = () => { while (/[\s,]/.test(d[i] ?? "")) i++; };
  for (skip(); i < d.length; skip()) {
    if (/[a-z]/i.test(d[i])) { cmd = d[i++]; out += cmd; if (ARGS[cmd.toLowerCase()] === undefined) return d; if (cmd.toLowerCase() === "z") continue; }
    const need = ARGS[cmd.toLowerCase()];
    if (!need) return d;
    for (let k = 0; k < need; k++) {
      skip();
      let n: string;
      if (need === 7 && (k === 3 || k === 4)) {
        n = d[i++];
        if (n !== "0" && n !== "1") return d;
      } else {
        const m = new RegExp(NUMBER, "iy");
        m.lastIndex = i;
        const hit = m.exec(d);
        if (!hit) return d;
        i += hit[0].length;
        n = short(+hit[0], p);
      }
      const last = out[out.length - 1];
      out += /[a-z]/i.test(last ?? "a") || n[0] === "-" ? n : ` ${n}`;
    }
  }
  return out;
}

const NAMED: Record<string, string> = { black: "#000000", white: "#ffffff", red: "#ff0000", blue: "#0000ff", green: "#008000", gray: "#808080", grey: "#808080" };
const COLOR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\b(?:black|white|red|blue|green|gr[ae]y)\b/gi;
const norm = (c: string) => {
  const x = c.toLowerCase();
  if (NAMED[x]) return NAMED[x];
  if (/^#[0-9a-f]{3}$/.test(x)) return "#" + [...x.slice(1)].map((h) => h + h).join("");
  return x;
};
/** Colours used in fill, stroke, stop-color and style, with how often each appears. */
export function colors(svg: string) {
  const counts = new Map<string, number>();
  const re = /(?:fill|stroke|stop-color|color)\s*[=:]\s*["']?([^"';>\s]+(?:\([^)]*\))?)/gi;
  for (const m of svg.matchAll(re)) {
    const c = m[1];
    if (/^url\(/i.test(c) || !COLOR.test(c)) continue;
    COLOR.lastIndex = 0;
    const k = norm(c);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([c, n]) => ({ c, n }));
}
export function recolor(svg: string, map: Record<string, string>) {
  return svg.replace(/((?:fill|stroke|stop-color|color)\s*[=:]\s*["']?)([^"';>\s]+(?:\([^)]*\))?)/gi, (all, pre, c) => {
    const to = map[norm(c)];
    return to ? pre + to : all;
  });
}

export type CodeKind = "datauri" | "css" | "base64" | "jsx" | "html";
export function code(svg: string, kind: CodeKind, name = "Icon") {
  const uri = "data:image/svg+xml," + (svg.includes("'") ? svg : svg.replace(/"/g, "'")).replace(/[\r\n%"#()<>?[\\\]^`{|}]/g, encodeURIComponent);
  switch (kind) {
    case "datauri": return uri;
    case "css": return `.icon {\n  background-image: url("${uri}");\n  background-repeat: no-repeat;\n  background-size: contain;\n}`;
    case "base64": return "data:image/svg+xml;base64," + btoa(String.fromCharCode(...new TextEncoder().encode(svg)));
    case "html": return `<img src="${uri.replace(/"/g, "&quot;")}" alt="" width="24" height="24">`;
    case "jsx": {
      const comp = name.replace(/[^A-Za-z0-9]/g, "").replace(/^[^A-Za-z]+/, "") || "Icon";
      const jsx = svg
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/\sxmlns:\w+="[^"]*"/g, "")
        .replace(/\sxml:(\w)(\w*)=/g, (_, a, b) => ` xml${a.toUpperCase()}${b}=`)
        // Curly brackets mean code in JSX, so styles and texts with them become strings.
        .replace(/>([^<]*[{}][^<]*)</g, (_, t: string) => `>{${JSON.stringify(t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"))}}<`)
        .replace(/<svg\b/, "<svg {...props}")
        .replace(/\s(?!aria-|data-)([a-z]+)-([a-z])([a-z-]*)=/g, (_, a, b, c) => ` ${a}${b.toUpperCase()}${c.replace(/-([a-z])/g, (__: string, x: string) => x.toUpperCase())}=`)
        .replace(/\sclass=/g, " className=")
        .replace(/\sxlink:href=/g, " href=")
        .replace(/\sstyle="([^"]*)"/g, (_, css: string) => ` style={{${css.split(";").filter(Boolean).map((d) => { const [k, ...v] = d.split(":"); return `${k.trim().replace(/-([a-z])/g, (__: string, x: string) => x.toUpperCase())}: ${JSON.stringify(v.join(":").trim())}`; }).join(", ")}}}`);
      return `import type { SVGProps } from "react";\n\nexport function ${comp[0].toUpperCase() + comp.slice(1)}(props: SVGProps<SVGSVGElement>) {\n  return (\n    ${jsx}\n  );\n}\n`;
    }
  }
}
