/** Regex app logic: run a pattern (also inside a worker), explain it in words, a pattern library and code snippets. */
export type Flag = "g" | "i" | "m" | "s" | "u" | "y" | "v";
export type Hit = { i: number; len: number; text: string; groups: (string | undefined)[]; named: Record<string, string | undefined> };
export type RunIn = { pattern: string; flags: string; text: string; replace?: string; max?: number };
export type RunOut = { hits: Hit[]; total: number; replaced?: string; parts?: string[]; error?: string; names: string[] };

export function run({ pattern, flags, text, replace, max = 2000 }: RunIn): RunOut {
  let re: RegExp;
  try {
    re = new RegExp(pattern, flags.includes("g") ? flags : flags + "g");
  } catch (e) {
    return { hits: [], total: 0, error: (e as Error).message, names: [] };
  }
  const hits: Hit[] = [];
  let total = 0;
  for (const m of text.matchAll(re)) {
    total++;
    if (hits.length < max) hits.push({ i: m.index ?? 0, len: m[0].length, text: m[0], groups: m.slice(1), named: { ...(m.groups ?? {}) } });
  }
  const names = [...pattern.matchAll(/\(\?<([A-Za-z_$][\w$]*)>/g)].map((m) => m[1]);
  const single = new RegExp(pattern, flags.replace("g", ""));
  return {
    hits,
    total,
    names,
    replaced: replace === undefined ? undefined : text.replace(flags.includes("g") ? re : single, replace),
    parts: text.split(flags.includes("g") ? re : single).filter((p) => p !== undefined),
  };
}

type L = { en: string; de: string };
export type Token = { src: string; what: L; depth: number; kind: "group" | "class" | "quant" | "anchor" | "esc" | "alt" | "lit" | "end" };

const ESC: Record<string, L> = {
  d: { en: "a digit 0-9", de: "eine Ziffer 0-9" }, D: { en: "anything but a digit", de: "alles außer einer Ziffer" },
  w: { en: "a letter, digit or _", de: "Buchstabe, Ziffer oder _" }, W: { en: "anything but a letter, digit or _", de: "alles außer Buchstabe, Ziffer oder _" },
  s: { en: "whitespace", de: "ein Leerraum (Leerzeichen, Tab, Umbruch)" }, S: { en: "anything but whitespace", de: "alles außer Leerraum" },
  b: { en: "a word boundary", de: "eine Wortgrenze" }, B: { en: "not a word boundary", de: "keine Wortgrenze" },
  n: { en: "a line break", de: "ein Zeilenumbruch" }, t: { en: "a tab", de: "ein Tab" }, r: { en: "a carriage return", de: "ein Wagenrücklauf" },
};
const quantWords = (q: string): L => {
  const lazy = q.length > 1 && q.endsWith("?") && !/^\{/.test(q) ? true : /\}\?$/.test(q);
  const base = lazy ? q.slice(0, -1) : q;
  const lz = lazy ? { en: ", as few as possible", de: ", so wenige wie möglich" } : { en: "", de: "" };
  if (base === "*") return { en: `zero or more times${lz.en}`, de: `beliebig oft, auch keinmal${lz.de}` };
  if (base === "+") return { en: `one or more times${lz.en}`, de: `einmal oder öfter${lz.de}` };
  if (base === "?") return { en: "optional", de: "optional" };
  const m = base.match(/^\{(\d+)(,(\d*))?\}$/);
  if (!m) return { en: base, de: base };
  if (!m[2]) return { en: `exactly ${m[1]} times`, de: `genau ${m[1]}-mal` };
  if (!m[3]) return { en: `at least ${m[1]} times${lz.en}`, de: `mindestens ${m[1]}-mal${lz.de}` };
  return { en: `${m[1]} to ${m[3]} times${lz.en}`, de: `${m[1]}- bis ${m[3]}-mal${lz.de}` };
};

/** Explain a pattern piece by piece. Not a full parser, but it covers what people write by hand. */
export function explain(p: string): Token[] {
  const out: Token[] = [];
  let depth = 0, i = 0;
  const push = (src: string, what: L, kind: Token["kind"], d = depth) => out.push({ src, what, kind, depth: d });
  while (i < p.length) {
    const c = p[i];
    if (c === "\\") {
      const n = p[i + 1] ?? "";
      if (/\d/.test(n)) { const m = p.slice(i + 1).match(/^\d+/)![0]; push("\\" + m, { en: `the same text as group ${m}`, de: `derselbe Text wie Gruppe ${m}` }, "esc"); i += 1 + m.length; continue; }
      if (n === "k") { const m = p.slice(i).match(/^\\k<([^>]+)>/); if (m) { push(m[0], { en: `the same text as group "${m[1]}"`, de: `derselbe Text wie Gruppe „${m[1]}“` }, "esc"); i += m[0].length; continue; } }
      if (n === "u" || n === "x") { const m = p.slice(i).match(/^\\(u\{[0-9a-f]+\}|u[0-9a-f]{4}|x[0-9a-f]{2})/i); if (m) { const cp = Math.min(0x10ffff, parseInt(m[1].replace(/[ux{}]/gi, ""), 16)); push(m[0], { en: `the character "${String.fromCodePoint(cp)}"`, de: `das Zeichen „${String.fromCodePoint(cp)}“` }, "esc"); i += m[0].length; continue; } }
      if (n === "p" || n === "P") { const m = p.slice(i).match(/^\\[pP]\{([^}]+)\}/); if (m) { const L = m[1] === "L" || m[1] === "Letter"; push(m[0], n === "p" ? { en: L ? "any letter, also umlauts and accents" : `a character with property ${m[1]}`, de: L ? "ein Buchstabe, auch Umlaute und Akzente" : `ein Zeichen mit Eigenschaft ${m[1]}` } : { en: `a character without property ${m[1]}`, de: `ein Zeichen ohne Eigenschaft ${m[1]}` }, "esc"); i += m[0].length; continue; } }
      push(c + n, ESC[n] ?? { en: `the character "${n}"`, de: `das Zeichen „${n}“` }, ESC[n] && /[bB]/.test(n) ? "anchor" : "esc");
      i += 2;
      continue;
    }
    if (c === "[") {
      let j = i + 1;
      if (p[j] === "^") j++;
      if (p[j] === "]") j++;
      while (j < p.length && p[j] !== "]") j += p[j] === "\\" ? 2 : 1;
      const src = p.slice(i, j + 1), neg = src[1] === "^";
      const inner = src.slice(neg ? 2 : 1, -1).replace(/\\d/g, "0-9").replace(/\\w/g, "a-z A-Z 0-9 _").replace(/\\s/g, "␣");
      push(src, neg ? { en: `any character except ${inner}`, de: `ein Zeichen außer ${inner}` } : { en: `one of ${inner}`, de: `eines von ${inner}` }, "class");
      i = j + 1;
      continue;
    }
    if (c === "(") {
      const m = p.slice(i).match(/^\((\?:|\?=|\?!|\?<=|\?<!|\?<([^>]+)>)?/)!;
      const kind = m[1];
      const what: L = !kind ? { en: `group ${out.filter((t) => t.kind === "group" && /^\((?!\?)|^\(\?</.test(t.src)).length + 1}, remembered`, de: `Gruppe ${out.filter((t) => t.kind === "group" && /^\((?!\?)|^\(\?</.test(t.src)).length + 1}, wird gemerkt` }
        : kind === "?:" ? { en: "group, not remembered", de: "Gruppe, wird nicht gemerkt" }
        : kind === "?=" ? { en: "followed by …", de: "danach muss folgen …" }
        : kind === "?!" ? { en: "not followed by …", de: "danach darf nicht folgen …" }
        : kind === "?<=" ? { en: "preceded by …", de: "davor muss stehen …" }
        : kind === "?<!" ? { en: "not preceded by …", de: "davor darf nicht stehen …" }
        : { en: `group "${m[2]}"`, de: `Gruppe „${m[2]}“` };
      push(m[0], what, "group");
      depth++;
      i += m[0].length;
      continue;
    }
    if (c === ")") { depth = Math.max(0, depth - 1); push(")", { en: "end of group", de: "Ende der Gruppe" }, "end"); i++; }
    else if (c === "|") { push("|", { en: "or", de: "oder" }, "alt"); i++; }
    else if (c === "^") { push("^", { en: "start of the text (or line with m)", de: "Anfang des Textes (oder der Zeile mit m)" }, "anchor"); i++; }
    else if (c === "$") { push("$", { en: "end of the text (or line with m)", de: "Ende des Textes (oder der Zeile mit m)" }, "anchor"); i++; }
    else if (c === ".") { push(".", { en: "any character except a line break", de: "ein beliebiges Zeichen außer Zeilenumbruch" }, "esc"); i++; }
    else if (/[*+?{]/.test(c)) {
      const m = p.slice(i).match(/^(\*|\+|\?|\{\d+(,\d*)?\})\??/);
      if (m) { push(m[0], quantWords(m[0]), "quant"); i += m[0].length; }
      else { push(c, { en: `the character "${c}"`, de: `das Zeichen „${c}“` }, "lit"); i++; }
    } else {
      const m = p.slice(i).match(/^[^\\[\]()|^$.*+?{]+/)![0];
      // A quantifier binds to the last character only, so leave that one on its own.
      const text = /[*+?{]/.test(p[i + m.length] ?? "") && m.length > 1 ? m.slice(0, -1) : m;
      push(text, { en: `the text "${text}"`, de: `der Text „${text}“` }, "lit");
      i += text.length;
    }
  }
  return out;
}

export type LibItem = { id: string; name: L; pattern: string; flags: string; sample: string };
export const LIBRARY: LibItem[] = [
  { id: "email", name: { en: "E-mail address", de: "E-Mail-Adresse" }, pattern: "[\\w.+-]+@[\\w-]+(\\.[\\w-]+)*\\.[a-z]{2,}", flags: "gi", sample: "Schreib an hallo@plumari.io oder team@beispiel.de." },
  { id: "url", name: { en: "Web address", de: "Webadresse" }, pattern: "https?:\\/\\/[^\\s<>\"']*[^\\s<>\"'.,;:!?)]", flags: "gi", sample: "Mehr auf https://plumari.io/de und http://example.com/a?b=1." },
  { id: "plz", name: { en: "German postcode", de: "Postleitzahl (DE)" }, pattern: "\\b\\d{5}\\b", flags: "g", sample: "10115 Berlin, 80331 München" },
  { id: "phone", name: { en: "German phone number", de: "Telefonnummer (DE)" }, pattern: "(\\+49|0)[\\s/-]?\\(?\\d{2,5}\\)?[\\s/-]?\\d{3,}([\\s-]?\\d+)*", flags: "g", sample: "Ruf an: 030 1234567 oder +49 171 2345678." },
  { id: "iban", name: { en: "IBAN", de: "IBAN" }, pattern: "\\b[A-Z]{2}\\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\\b", flags: "g", sample: "IBAN: DE89 3704 0044 0532 0130 00" },
  { id: "dateDe", name: { en: "Date 31.12.2026", de: "Datum 31.12.2026" }, pattern: "\\b(?<tag>0?[1-9]|[12]\\d|3[01])\\.(?<monat>0?[1-9]|1[0-2])\\.(?<jahr>\\d{4})\\b", flags: "g", sample: "Am 24.12.2026 und am 1.1.2027." },
  { id: "dateIso", name: { en: "Date 2026-12-31", de: "Datum 2026-12-31" }, pattern: "\\b(?<year>\\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\\d|3[01])\\b", flags: "g", sample: "Deadline 2026-12-31, Start 2027-01-04." },
  { id: "time", name: { en: "Time 14:30", de: "Uhrzeit 14:30" }, pattern: "\\b([01]?\\d|2[0-3]):[0-5]\\d\\b", flags: "g", sample: "Treffen um 9:15 und 14:30 Uhr." },
  { id: "price", name: { en: "Euro amount", de: "Eurobetrag" }, pattern: "\\d{1,3}(?:\\.\\d{3})*(?:,\\d{2})?\\s?(?:€|EUR)", flags: "g", sample: "Kostet 1.299,00 € statt 1.499 EUR." },
  { id: "hex", name: { en: "Hex colour", de: "Hex-Farbe" }, pattern: "#(?:[0-9a-f]{3}){1,2}\\b", flags: "gi", sample: "color: #5340D6; background: #fff;" },
  { id: "ipv4", name: { en: "IPv4 address", de: "IPv4-Adresse" }, pattern: "\\b(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b", flags: "g", sample: "Server 192.168.0.12, falsch 300.1.1.1" },
  { id: "word", name: { en: "Words with umlauts", de: "Wörter mit Umlauten" }, pattern: "\\p{L}+", flags: "gu", sample: "Grüße aus Köln, Straße 5" },
  { id: "dup", name: { en: "Doubled word", de: "Doppeltes Wort" }, pattern: "\\b(\\p{L}+)\\s+\\1\\b", flags: "giu", sample: "Das ist ist ein Test mit mit Fehlern." },
  { id: "tag", name: { en: "HTML tag", de: "HTML-Tag" }, pattern: "<\\/?([a-z][a-z0-9-]*)\\b[^>]*>", flags: "gi", sample: "<p class=\"x\">Hallo <b>Welt</b></p>" },
];

export type CodeLang = "js" | "py" | "php" | "java" | "cs";
/** Inside single quotes PHP reads two backslashes as one. */
const quoted = (s: string) => s.replace(/\\(?=[\\']|$)/g, "\\\\").replace(/'/g, "\\'");
/** Put a backslash before each `mark` that has none yet. */
const guard = (s: string, mark: string) => s.replace(/\\[\s\S]|[\s\S]/g, (c) => (c === mark ? `\\${c}` : c));
export function code(lang: CodeLang, pattern: string, flags: string, rep?: string) {
  const g = flags.includes("g");
  // Each language spells "the whole match" and "named group" its own way.
  const replace = rep === undefined ? undefined : lang === "java" || lang === "cs" ? rep.replace(/\$&/g, "$$0").replace(/\$<([^>]+)>/g, "$${$1}") : lang === "php" ? rep.replace(/\$&/g, "$$0") : rep;
  switch (lang) {
    case "js":
      return replace !== undefined
        ? `const result = text.replace(/${guard(pattern, "/") || "(?:)"}/${flags}, ${JSON.stringify(replace)});`
        : `const re = /${guard(pattern, "/") || "(?:)"}/${g ? flags : flags + "g"};\nfor (const m of text.matchAll(re)) {\n  console.log(m.index, m[0]);\n}`;
    case "py": {
      const f = [flags.includes("i") && "re.IGNORECASE", flags.includes("m") && "re.MULTILINE", flags.includes("s") && "re.DOTALL"].filter(Boolean).join(" | ");
      const pat = `r"${guard(pattern.replace(/\(\?<(?![=!])/g, "(?P<").replace(/\\k<([^>]+)>/g, "(?P=$1)"), '"')}"`;
      return replace !== undefined
        ? `import re\n\nresult = re.sub(${pat}, ${JSON.stringify(replace.replace(/\$&/g, "\\g<0>").replace(/\$<([^>]+)>/g, "\\g<$1>").replace(/\$(\d)/g, "\\$1"))}, text${f ? `, flags=${f}` : ""})`
        : `import re\n\nfor m in re.finditer(${pat}, text${f ? `, ${f}` : ""}):\n    print(m.start(), m.group(0))`;
    }
    case "php": {
      const pat = `'/${quoted(guard(pattern, "/"))}/${flags.replace(/[gyv]/g, "")}'`;
      return replace !== undefined
        ? `$result = preg_replace(${pat}, '${replace.replace(/'/g, "\\'")}', $text);`
        : `preg_match_all(${pat}, $text, $matches, PREG_OFFSET_CAPTURE);\nprint_r($matches[0]);`;
    }
    case "java": {
      const f = [flags.includes("i") && "Pattern.CASE_INSENSITIVE", flags.includes("m") && "Pattern.MULTILINE", flags.includes("s") && "Pattern.DOTALL", flags.includes("u") && "Pattern.UNICODE_CHARACTER_CLASS"].filter(Boolean).join(" | ");
      const pat = JSON.stringify(pattern);
      return replace !== undefined
        ? `String result = Pattern.compile(${pat}${f ? `, ${f}` : ""}).matcher(text).replaceAll(${JSON.stringify(replace)});`
        : `Matcher m = Pattern.compile(${pat}${f ? `, ${f}` : ""}).matcher(text);\nwhile (m.find()) {\n    System.out.println(m.start() + " " + m.group());\n}`;
    }
    case "cs": {
      const f = [flags.includes("i") && "RegexOptions.IgnoreCase", flags.includes("m") && "RegexOptions.Multiline", flags.includes("s") && "RegexOptions.Singleline"].filter(Boolean).join(" | ");
      const pat = `@"${pattern.replace(/"/g, '""')}"`;
      return replace !== undefined
        ? `var result = Regex.Replace(text, ${pat}, ${JSON.stringify(replace)}${f ? `, ${f}` : ""});`
        : `foreach (Match m in Regex.Matches(text, ${pat}${f ? `, ${f}` : ""}))\n    Console.WriteLine($"{m.Index} {m.Value}");`;
    }
  }
}
