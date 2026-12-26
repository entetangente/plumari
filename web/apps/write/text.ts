/** Text statistics, readability and a small safe Markdown renderer for plumari schreiben. */
type L = "en" | "de";
/** A word. Numbers like 3,5 or 1.000 and letters with separate accents (text from a Mac) stay whole. */
export const WORD = /[\p{L}\p{N}](?:[\p{L}\p{N}\p{M}'’-]|(?<=\p{N})[.,:](?=\p{N}))*/gu;
const count = (s: string) => (s.match(WORD) || []).length;

const ABBR = new Set(
  "z b d h u a o ä bzw ca usw etc evtl ggf inkl exkl max min nr str tel vgl dr prof hr fr st abs art bsp bspw sog zzgl mio mrd geb gest jh mr mrs ms vs e g i no approx dept est inc ltd jr sr fig vol jan feb mär apr aug sep sept okt oct nov dez dec".split(" "),
);
const OPEN_ENDED = new Set(["usw", "etc", "inc", "ltd"]);

/** Does the full stop at the end of this piece belong to an abbreviation or an ordinal ("z. B.", "3. Mai")? */
function abbreviated(before: string, after: string) {
  const w = /([\p{L}\p{N}]+)\.$/u.exec(before)?.[1];
  if (!w) return false;
  if (/^\d{1,2}$/.test(w)) return /^(\p{Ll}|Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember|Jahrhundert|Klasse|Platz|Stock|Kapitel|\d)/u.test(after);
  if (/^(?:abb|tab|gl|gln|fig|eq|kap)$/i.test(w) && /^\(?\d/.test(after)) return true; // "siehe Abb. 1"
  if (OPEN_ENDED.has(w.toLowerCase())) return /^\p{Ll}/u.test(after);
  return ABBR.has(w.toLowerCase());
}

/** Sentences as they stand in the text. Headings and list items count on their own. */
export function sentences(text: string) {
  const out: string[] = [];
  let from = 0;
  const push = (to: number) => {
    const s = text.slice(from, to).trim();
    if (count(s)) out.push(s);
    from = to;
  };
  for (const m of text.matchAll(/([.!?…]+["'”“»)\]]*)\s+|\n\s*\n|\n(?=\s*(?:[-*+]|#{1,6}|\d+[.)])\s)|\n(?<=^#{1,6} .*\n)/gm)) {
    const end = m.index + (m[1]?.length ?? 0);
    const paragraph = /\n\s*\n/.test(m[0]);
    if (m[1] && !paragraph) {
      const before = text.slice(Math.max(from, end - 40), end);
      if (/^\s*\d+\.$/.test(before) && /(^|\n)\s*\d+\.$/.test(text.slice(from, end))) continue; // list number
      if (abbreviated(before, text.slice(m.index + m[0].length, m.index + m[0].length + 14))) continue;
    }
    push(m.index + m[0].length);
  }
  push(text.length);
  return out;
}

export function syllables(word: string, lang: L) {
  const w = word.toLowerCase().normalize("NFC").replace(/[^\p{L}]/gu, "");
  if (!w) return 0;
  if (lang === "de") {
    // Every vowel is spoken in German, including a final e. Only these pairs make one sound.
    return Math.max(1, w.match(/aa|ee|oo|ie(?!r?[nr]$)|ei|ai|au|eu|äu|ui(?=t|$)|qu[aeiouäöüy]|[aeiouyäöüéèàáâêîôû]/g)?.length ?? 1);
  }
  const groups = w.match(/[aeiouyäöüéèàáâêîôû]+/g)?.length ?? 1;
  const silentE = /[^aeiouyl]e$|[aeiouy]le$/.test(w) && w.length > 3 ? 1 : 0;
  const silentEd = /[^aeiouytd]ed$/.test(w) && w.length > 4 ? 1 : 0;
  return Math.max(1, groups - silentE - silentEd);
}

const HINT = {
  de: new Set("der die das und ist nicht ein eine einen zu den dem mit von im auch es auf für wir ich sie sind war wird werden dass aber oder wie noch nur nach bei aus wenn kann haben hat".split(" ")),
  en: new Set("the and of to in is it that for on with as are be this was at by from not you your we have has or an but they which will can would there their what about if".split(" ")),
};
/** Language of the text itself. A German text should be judged as German on the English page too. */
export function textLanguage(text: string, fallback: L): L {
  const words = (text.slice(0, 20_000).toLowerCase().match(WORD) || []).slice(0, 2000);
  const de = words.filter((w) => HINT.de.has(w)).length;
  const en = words.filter((w) => HINT.en.has(w)).length;
  return de + en < 3 || de === en ? fallback : de > en ? "de" : "en";
}

const FILLER = {
  en: ["really", "very", "just", "basically", "actually", "quite", "literally", "simply", "totally", "somehow"],
  de: ["eigentlich", "halt", "eben", "quasi", "irgendwie", "sozusagen", "wirklich", "ziemlich", "einfach", "total", "durchaus", "gewissermaßen"],
};
const STOP = new Set("the a an and or of to in is it that for on with as are be this was at by from not you your we i de der die das und ist ein eine einen zu den dem des mit von im nicht sich auch es auf für wir ich du sie er sind war wird werden dass aber oder wie noch nur nach bei aus wenn kann haben hat als am zum zur um so has have had but they their there which will can would what if".split(" "));

export function analyse(text: string, ui: L) {
  const lang = textLanguage(text, ui);
  const words = text.match(WORD) || [];
  const sents = sentences(text);
  const syl = words.reduce((n, w) => n + syllables(w, lang), 0);
  const asl = words.length / Math.max(1, sents.length);
  const asw = syl / Math.max(1, words.length);
  const score = lang === "de" ? 180 - asl - 58.5 * asw : 206.835 - 1.015 * asl - 84.6 * asw;
  const freq = new Map<string, number>();
  words.forEach((w) => {
    const k = w.toLowerCase();
    if (k.length > 2 && !STOP.has(k)) freq.set(k, (freq.get(k) || 0) + 1);
  });
  const fill = new Map<string, number>();
  words.forEach((w) => FILLER[lang].includes(w.toLowerCase()) && fill.set(w.toLowerCase(), (fill.get(w.toLowerCase()) || 0) + 1));
  return {
    lang,
    words: words.length,
    chars: [...text].length,
    noSpace: [...text.replace(/\s/g, "")].length,
    sentences: sents.length,
    paras: text.split(/\n\s*\n/).filter((p) => p.trim()).length,
    longSentences: sents.filter((s) => count(s) > 25),
    avgSentence: asl,
    score: words.length >= 10 ? Math.max(0, Math.min(100, score)) : NaN,
    top: [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10),
    filler: [...fill.entries()].sort((a, b) => b[1] - a[1]),
  };
}

export function scoreLabel(score: number, lang: "en" | "de") {
  const bands = lang === "de" ? ["sehr schwer", "schwer", "mittelschwer", "mittel", "leicht", "sehr leicht"] : ["very hard", "hard", "fairly hard", "standard", "easy", "very easy"];
  return bands[score < 30 ? 0 : score < 50 ? 1 : score < 60 ? 2 : score < 70 ? 3 : score < 80 ? 4 : 5];
}

/* ---------- Formulas in a text: $…$ and \(…\) in the line, $$…$$ and \[…\] on their own ---------- */
/** Code is skipped. A $ next to a digit outside, as in "$5 or $10", is money. */
const MATH = /(```[\s\S]*?(?:```|$)|`[^`\n]+`)|\$\$([^$]+)\$\$|\\\[([\s\S]+?)\\\]|\\\(([^\n]+?)\\\)|(?<![\\$\p{L}\p{N}])\$(?=[^\s$])([^$\n]*?[^\s\\$])\$(?!\d)/gu;
const MARK = "\u0001";
export function splitMath(src: string) {
  const math: { tex: string; display: boolean; raw: string }[] = [];
  const text = src.replaceAll(MARK, "").replace(MATH, (raw, code, d1, d2, i1, i2) => {
    // "$10 a month, not US$" is no formula either.
    if (code || (i2 && /^\d[\d.,]*\s[^\\]*\p{L}{3}/u.test(i2))) return raw;
    const display = !!(d1 ?? d2);
    math.push({ tex: (d1 ?? d2 ?? i1 ?? i2).trim(), display, raw });
    const mark = `${MARK}${math.length - 1}${MARK}`;
    return display ? `\n\n${mark}\n\n` : mark;
  });
  return { text, math };
}

/* ---------- Markdown → HTML (escaped first, so pasted HTML never runs) ---------- */
const escHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
function inline(src: string) {
  // Code and links first, set aside so that * and _ inside them stay as typed.
  const kept: string[] = [];
  const keep = (html: string) => `\u0000${kept.push(html) - 1}\u0000`;
  const s = src
    .replace(/\u0000/g, "")
    .replace(/`([^`]+)`/g, (_, c) => keep(`<code>${c}</code>`))
    .replace(/\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, (_, u) => `](${keep(u)})`);
  const html = s
    .replace(/\*\*((?:[^*]|\*(?!\*))+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
    .replace(/(^|[^\p{L}\p{N}_])_([^_\s](?:[^_]*[^_\s])?)_(?![\p{L}\p{N}_])/gu, "$1<em>$2</em>")
    .replace(/~~([^~]+)~~/g, "<del>$1</del>")
    .replace(/\[([^\]]+)\]\((\u0000\d+\u0000)\)/g, '<a href="$2" rel="noopener noreferrer" target="_blank">$1</a>');
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);
}
/** `math` gives the picture or markup of a formula. Without an answer it stays as typed. */
export function markdown(src: string, math?: (tex: string, display: boolean) => string | undefined): string {
  if (math) {
    const m = splitMath(src);
    return markdown(m.text).replace(/(<p>)?\u0001(\d+)\u0001/g, (_, p = "", i) => {
      const f = m.math[Number(i)];
      return `${f.display && p ? '<p class="math">' : p}${math(f.tex, f.display) ?? escHtml(f.raw)}`;
    });
  }
  const lines = escHtml(src).split("\n");
  const out: string[] = [];
  let list: "ul" | "ol" | null = null;
  let para: string[] = [];
  let code: string[] | null = null;
  const flush = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    para = [];
  };
  const close = () => {
    if (list) out.push(`</${list}>`);
    list = null;
  };
  for (const l of lines) {
    if (code) {
      if (/^```/.test(l)) {
        out.push(`<pre><code>${code.join("\n")}</code></pre>`);
        code = null;
      } else code.push(l);
      continue;
    }
    if (/^```/.test(l)) { flush(); close(); code = []; continue; }
    const h = /^(#{1,4})\s+(.*)$/.exec(l);
    const ul = /^\s*[-*+]\s+(.*)$/.exec(l);
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(l);
    const q = /^&gt;\s?(.*)$/.exec(l);
    if (h) { flush(); close(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); }
    else if (ul || ol) {
      flush();
      const kind = ul ? "ul" : "ol";
      if (list !== kind) { close(); out.push(`<${kind}>`); list = kind; }
      out.push(`<li>${inline((ul ?? ol)![1])}</li>`);
    } else if (q) { flush(); close(); out.push(`<blockquote>${inline(q[1])}</blockquote>`); }
    else if (/^\s*(---|\*\*\*)\s*$/.test(l)) { flush(); close(); out.push("<hr>"); }
    else if (!l.trim()) { flush(); close(); }
    else { close(); para.push(l); }
  }
  if (code) out.push(`<pre><code>${code.join("\n")}</code></pre>`);
  flush();
  close();
  return out.join("\n");
}
