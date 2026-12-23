/**
 * References for papers: APA 7, Harvard (Cite Them Right) and DIN ISO 690 (name and year), in
 * German and English. Everything is put together on the device from what the person enters or
 * brings along as BibTeX or RIS. Nothing is looked up online.
 */
export type Kind = "book" | "chapter" | "article" | "web" | "thesis";
export type Style = "apa" | "harvard" | "din";
export type Lang = "de" | "en";
export type Source = {
  id: string; kind: Kind;
  /** "Müller, Anna; Schmidt, Ben". A name without a comma is an organisation. */
  authors: string; year: string; title: string;
  /** journal, edited book or website */
  container: string; editors: string;
  publisher: string; place: string; edition: string;
  volume: string; issue: string; pages: string;
  /** full date of a web page, 2026-03-05 */
  date: string; url: string; doi: string; accessed: string;
  /** "Dissertation", "Masterarbeit" */
  degree: string;
};
export const KINDS: Kind[] = ["book", "chapter", "article", "web", "thesis"];
export const STYLES: Style[] = ["apa", "harvard", "din"];
/** Text with italics. */
export type Piece = { t: string; i?: boolean };

let seq = 0;
const TEXTS = ["authors", "year", "title", "container", "editors", "publisher", "place", "edition", "volume", "issue", "pages", "date", "url", "doi", "accessed", "degree"] as const;
export function source(x: Partial<Source> = {}): Source {
  const out = { id: typeof x.id === "string" && x.id ? x.id : `s${Date.now().toString(36)}${seq++}`, kind: KINDS.includes(x.kind as Kind) ? (x.kind as Kind) : "book" } as Source;
  for (const k of TEXTS) out[k] = typeof x[k] === "string" ? x[k].slice(0, 2000) : "";
  return out;
}

/* ---------- names ---------- */
type Name = { last: string; first: string };
export const names = (t: string): Name[] => t.split(";").map((x) => x.trim()).filter(Boolean).map((x) => {
  const i = x.indexOf(",");
  return i < 0 ? { last: x, first: "" } : { last: x.slice(0, i).trim(), first: x.slice(i + 1).trim() };
});
/** "Anna-Lena Maria" becomes "A.-L. M." */
const initials = (first: string) => first.split(/\s+/).filter(Boolean).map((w) => w.split("-").filter(Boolean).map((p) => `${p[0].toUpperCase()}.`).join("-")).join(" ");
const join = (list: string[], last: string) => (list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")}${last}${list.at(-1)}`);

/* ---------- small things ---------- */
const MONTHS = { de: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"], en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] };
const parts = (iso: string) => /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
const long = (iso: string, lang: Lang) => {
  const m = parts(iso);
  return m && MONTHS[lang][+m[2] - 1] ? (lang === "de" ? `${+m[3]}. ${MONTHS.de[+m[2] - 1]} ${m[1]}` : `${+m[3]} ${MONTHS.en[+m[2] - 1]} ${m[1]}`) : "";
};
const yearOf = (s: Source) => s.year.trim() || parts(s.date)?.[1] || "";
const range = (p: string) => p.trim().replace(/\s*(?:--?|–)\s*/g, "–");
const many = (p: string) => /[–,]/.test(range(p));
const doiOf = (s: Source) => s.doi.trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, "");
const link = (s: Source) => (doiOf(s) ? `https://doi.org/${doiOf(s)}` : s.url.trim());
const nth = (e: string) => {
  const n = parseInt(e, 10);
  const t = n % 100;
  return `${n}${t > 10 && t < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};
/** The first edition is never mentioned; "3., überarbeitete" stays as typed. */
const edition = (s: Source) => {
  const e = s.edition.trim().replace(/\s*(?:Auflage|Aufl\.?|edition|ed\.?|edn\.?)$/i, "").replace(/^(\d+)(?:\.|st|nd|rd|th)$/, "$1");
  return e === "1" ? "" : e;
};
const sentence = (t: string) => (/[.?!…]$/.test(t) ? t : `${t}.`);

class Text {
  out: Piece[] = [];
  /** Adds text; a full stop is not doubled after a title that ends in one, or in ? or !. */
  add(t: string, i = false) {
    if (!t) return this;
    const before = this.out.at(-1)?.t ?? "";
    const s = t.startsWith(".") && /[.?!]$/.test(before) ? t.slice(1) : t;
    if (!s) return this;
    if (!!this.out.at(-1)?.i === i && this.out.length) this.out[this.out.length - 1].t += s;
    else this.out.push(i ? { t: s, i } : { t: s });
    return this;
  }
}
export const plain = (p: Piece[]) => p.map((x) => x.t).join("");

/* ---------- the three styles ---------- */
function apa(s: Source, lang: Lang, suffix: string): Piece[] {
  const de = lang === "de";
  const list = (t: string) => {
    const n = names(t).map((x) => (x.first ? `${x.last}, ${initials(x.first)}` : x.last));
    if (n.length > 20) return `${n.slice(0, 19).join(", ")}, … ${n.at(-1)}`;
    return join(n, de ? " & " : ", & ");
  };
  const year = yearOf(s) ? `${yearOf(s)}${suffix}` : `${de ? "o. D." : "n.d."}${suffix && `-${suffix}`}`;
  const d = s.kind === "web" ? parts(s.date) : null;
  const when = d ? (de ? `${year}, ${+d[3]}. ${MONTHS.de[+d[2] - 1]}` : `${year}, ${MONTHS.en[+d[2] - 1]} ${+d[3]}`) : year;
  const who = list(s.authors);
  const whole = s.kind === "book" || s.kind === "web" || s.kind === "thesis";
  const o = new Text();
  const e = edition(s);
  const ed = e && (de ? `${/^\d+$/.test(e) ? `${e}.` : e} Aufl.` : /^\d+$/.test(e) ? `${nth(e)} ed.` : `${e} ed.`);
  const title = () => {
    o.add(s.title.trim(), whole);
    if (s.kind === "book" && ed) o.add(` (${ed})`);
    if (s.kind === "thesis") o.add(` [${[s.degree.trim() || (de ? "Dissertation" : "Doctoral dissertation"), s.publisher.trim()].filter(Boolean).join(", ")}]`);
  };
  if (who) {
    o.add(sentence(who)).add(` (${when}). `);
    title();
    o.add(". ");
  } else {
    title();
    o.add(`. (${when}). `);
  }
  if (s.kind === "chapter") {
    const eds = names(s.editors).map((x) => (x.first ? `${initials(x.first)} ${x.last}` : x.last));
    o.add("In ");
    if (eds.length) o.add(`${join(eds, eds.length > 2 && !de ? ", & " : " & ")} (${de ? "Hrsg." : eds.length > 1 ? "Eds." : "Ed."}), `);
    o.add(s.container.trim(), true);
    const extra = [ed, s.pages.trim() && `${de ? "S." : many(s.pages) ? "pp." : "p."} ${range(s.pages)}`].filter(Boolean).join(", ");
    if (extra) o.add(` (${extra})`);
    o.add(". ");
  }
  if (s.kind === "article") {
    o.add(s.container.trim(), true);
    if (s.volume.trim()) o.add(", ").add(s.volume.trim(), true);
    if (s.issue.trim()) o.add(`${s.volume.trim() ? "" : ", "}(${s.issue.trim()})`);
    if (s.pages.trim()) o.add(`, ${range(s.pages)}`);
    o.add(". ");
  }
  if (s.kind === "web" && s.container.trim() && s.container.trim() !== who) o.add(`${sentence(s.container.trim())} `);
  if ((s.kind === "book" || s.kind === "chapter") && s.publisher.trim() && s.publisher.trim() !== who) o.add(`${sentence(s.publisher.trim())} `);
  const u = link(s);
  // An access date is only for pages that keep changing, which is what a page without a date is.
  if (u) o.add(s.kind === "web" && !yearOf(s) && s.accessed ? (de ? `Abgerufen am ${long(s.accessed, "de")}, von ${u}` : `Retrieved ${enUs(s.accessed)}, from ${u}`) : u);
  return trim(o.out);
}
const enUs = (iso: string) => {
  const m = parts(iso);
  return m ? `${MONTHS.en[+m[2] - 1]} ${+m[3]}, ${m[1]}` : "";
};

function harvard(s: Source, lang: Lang, suffix: string): Piece[] {
  const de = lang === "de";
  const and = de ? " und " : " and ";
  const who = join(names(s.authors).map((x) => (x.first ? `${x.last}, ${initials(x.first).replace(/ /g, "")}` : x.last)), and);
  const year = `(${yearOf(s) || (de ? "o. J." : "no date")}${suffix})`;
  const whole = s.kind === "book" || s.kind === "web" || s.kind === "thesis";
  const o = new Text();
  const [q1, q2] = de ? ["„", "“"] : ["‘", "’"];
  if (who) o.add(`${who} ${year} `);
  if (whole) o.add(s.title.trim(), true);
  else o.add(`${q1}${s.title.trim()}${q2}`);
  if (!who) o.add(` ${year}`);
  const e = edition(s);
  const ed = e && (de ? `${/^\d+$/.test(e) ? `${e}.` : e} Aufl.` : /^\d+$/.test(e) ? `${nth(e)} edn.` : `${e} edn.`);
  const pub = [s.place.trim(), s.publisher.trim()].filter(Boolean).join(": ");
  const pages = s.pages.trim() && `${de ? "S." : many(s.pages) ? "pp." : "p."} ${range(s.pages)}`;
  if (s.kind === "chapter") {
    const eds = names(s.editors).map((x) => (x.first ? `${x.last}, ${initials(x.first).replace(/ /g, "")}` : x.last));
    o.add(", in ");
    if (eds.length) o.add(`${join(eds, and)} (${de ? "Hrsg." : eds.length > 1 ? "eds" : "ed."}) `);
    o.add(s.container.trim(), true);
    if (ed) o.add(`. ${ed}`);
    if (pub) o.add(`. ${pub}`);
    if (pages) o.add(`, ${pages}`);
  } else if (s.kind === "article") {
    o.add(", ").add(s.container.trim(), true);
    const nr = `${s.volume.trim()}${s.issue.trim() ? `(${s.issue.trim()})` : ""}`;
    if (nr) o.add(`, ${nr}`);
    if (pages) o.add(`, ${pages}`);
  } else if (s.kind === "thesis") {
    o.add(`. ${s.degree.trim() || (de ? "Dissertation" : "PhD thesis")}`);
    if (s.publisher.trim()) o.add(`. ${s.publisher.trim()}`);
  } else if (s.kind === "book") {
    if (ed) o.add(`. ${ed}`);
    if (pub) o.add(`. ${pub}`);
  } else if (s.container.trim() && s.container.trim() !== who) o.add(`. ${s.container.trim()}`);
  o.add(".");
  const u = link(s);
  if (u) o.add(` ${de ? "Verfügbar unter" : "Available at"}: ${u}`);
  if (u && s.accessed) o.add(` (${de ? "Zugriff am" : "Accessed"}: ${long(s.accessed, lang)}).`);
  else if (u) o.add(".");
  return trim(o.out);
}

function din(s: Source, lang: Lang, suffix: string): Piece[] {
  const de = lang === "de";
  const and = de ? " und " : " and ";
  // Family names in capitals; from the second person on the first name comes first.
  const people = (t: string) => join(names(t).map((x, i) => (!x.first ? upper(x.last) : i ? `${x.first} ${upper(x.last)}` : `${upper(x.last)}, ${x.first}`)), and);
  const who = people(s.authors);
  const year = `${yearOf(s) || (de ? "[ohne Datum]" : "[no date]")}${suffix}`;
  const whole = s.kind === "book" || s.kind === "web" || s.kind === "thesis";
  const o = new Text();
  if (who) o.add(`${who}, ${year}. `);
  o.add(s.title.trim(), whole);
  if (s.kind === "web") o.add(" [online]");
  if (!who) o.add(`, ${year}`);
  const e = edition(s);
  const ed = e && (de ? `${/^\d+$/.test(e) ? `${e}.` : e} Auflage` : /^\d+$/.test(e) ? `${nth(e)} ed.` : `${e} ed.`);
  const pub = [s.place.trim(), s.publisher.trim()].filter(Boolean).join(": ");
  const pages = s.pages.trim() && `${de ? "S." : many(s.pages) ? "pp." : "p."} ${range(s.pages)}`;
  if (s.kind === "chapter") {
    o.add(". In: ");
    const eds = people(s.editors);
    if (eds) o.add(`${eds}, ${de ? "Hrsg." : names(s.editors).length > 1 ? "eds." : "ed."} `);
    o.add(s.container.trim(), true);
    if (ed) o.add(`. ${ed}`);
    if (pub) o.add(`. ${pub}`);
    if (pages) o.add(`, ${pages}`);
  } else if (s.kind === "article") {
    o.add(". In: ").add(s.container.trim(), true);
    const nr = `${s.volume.trim()}${s.issue.trim() ? `(${s.issue.trim()})` : ""}`;
    if (nr) o.add(`. ${nr}`);
    if (pages) o.add(`, ${pages}`);
  } else if (s.kind === "thesis") {
    o.add(`. ${s.degree.trim() || (de ? "Dissertation" : "Dissertation")}`);
    if (pub) o.add(`. ${pub}`);
  } else if (s.kind === "book") {
    if (ed) o.add(`. ${ed}`);
    if (pub) o.add(`. ${pub}`);
  } else {
    if (s.container.trim() && s.container.trim() !== names(s.authors)[0]?.last) o.add(`. ${s.container.trim()}`);
    if (long(s.date, lang)) o.add(`${s.container.trim() && s.container.trim() !== names(s.authors)[0]?.last ? "," : "."} ${long(s.date, lang)}`);
  }
  const u = link(s);
  if (u && s.accessed) o.add(` [${de ? "Zugriff am" : "viewed"}: ${long(s.accessed, lang)}]`);
  o.add(".");
  if (u) o.add(` ${de ? "Verfügbar unter" : "Available from"}: ${u}`);
  return trim(o.out);
}
/** ß stays ß in capitals of names, otherwise WEISS and WEIß would be the same person. */
const upper = (t: string) => t.replace(/[^ß]+/g, (x) => x.toUpperCase());
function trim(p: Piece[]) {
  if (p.length) p[p.length - 1].t = p[p.length - 1].t.trimEnd();
  return p.filter((x) => x.t);
}

/* ---------- list and short references ---------- */
const people = (s: Source, style: Style, lang: Lang) => {
  const n = names(s.authors).map((x) => x.last);
  if (!n.length) return style === "apa" && s.kind !== "book" ? (lang === "de" ? `„${s.title.trim()}“` : `“${s.title.trim()}”`) : s.title.trim();
  const and = style === "apa" ? " & " : lang === "de" ? " und " : " and ";
  // Harvard names three people, APA and ISO 690 shorten from the third on.
  if (n.length > (style === "harvard" ? 3 : 2)) return `${n[0]} et al.`;
  return join(n, and);
};

export type Entry = { source: Source; pieces: Piece[]; short: string };
/** The list of references in alphabetical order. Same people, same year: a, b, c by title. */
export function bibliography(list: Source[], style: Style, lang: Lang): Entry[] {
  const compare = new Intl.Collator(lang).compare;
  const key = (s: Source) => names(s.authors).map((x) => `${x.last} ${x.first}`).join(" ") || s.title;
  const sorted = [...list].sort((a, b) => compare(key(a), key(b)) || compare(yearOf(a), yearOf(b)) || compare(a.title, b.title));
  // Two entries need letters as soon as their short references look alike.
  const look = (s: Source) => `${people(s, style, lang)}|${yearOf(s)}`;
  const seen = new Map<string, number>();
  const total = new Map<string, number>();
  for (const s of sorted) total.set(look(s), (total.get(look(s)) ?? 0) + 1);
  return sorted.map((s) => {
    const k = look(s);
    const i = seen.get(k) ?? 0;
    seen.set(k, i + 1);
    const suffix = total.get(k)! > 1 ? String.fromCharCode(97 + (i % 26)) : "";
    const none = style === "apa" ? (lang === "de" ? "o. D." : "n.d.") : lang === "de" ? "o. J." : "no date";
    const year = yearOf(s) ? `${yearOf(s)}${suffix}` : `${none}${suffix && `-${suffix}`}`;
    return { source: s, pieces: { apa, harvard, din }[style](s, lang, suffix), short: `(${people(s, style, lang)}${style === "din" ? " " : ", "}${year})` };
  });
}

/** What a reader would miss in this kind of source. */
export function gaps(s: Source): (keyof Source)[] {
  const need: Record<Kind, (keyof Source)[]> = { book: ["authors", "title", "publisher"], chapter: ["authors", "title", "container", "editors", "pages"], article: ["authors", "title", "container", "volume", "pages"], web: ["title", "url"], thesis: ["authors", "title", "publisher"] };
  const out = need[s.kind].filter((k) => !s[k].trim());
  if (s.kind !== "web" && !yearOf(s)) out.push("year");
  if (s.kind === "web" && !s.accessed) out.push("accessed");
  return out;
}

export const markdownOf = (p: Piece[]) => p.map((x) => (x.i ? `*${x.t}*` : x.t)).join("");
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** For Word and other writing programs, with the hanging indent that all three styles ask for. */
export const htmlOf = (list: Entry[]) => list.map((e) => `<p style="margin:0 0 8pt 36pt;text-indent:-36pt">${e.pieces.map((x) => (x.i ? `<i>${esc(x.t)}</i>` : esc(x.t))).join("")}</p>`).join("");

/* ---------- BibTeX and RIS ---------- */
export const readSources = (t: string): Source[] => (/^\s*TY {2}- /m.test(t) && !/^\s*@\w+\s*\{/.test(t) ? ris(t) : bibtex(t));

const ACCENT: Record<string, string> = { '"': "\u0308", "'": "\u0301", "`": "\u0300", "^": "\u0302", "~": "\u0303", "=": "\u0304", ".": "\u0307", u: "\u0306", v: "\u030c", H: "\u030b", c: "\u0327", k: "\u0328", r: "\u030a" };
const LETTERS: Record<string, string> = { ss: "ß", ae: "æ", AE: "Æ", oe: "œ", OE: "Œ", o: "ø", O: "Ø", aa: "å", AA: "Å", l: "ł", L: "Ł", i: "i", j: "j" };
function untex(t: string) {
  return t
    .replace(/\\(["'`^~=.])\s*\{?\\?([A-Za-z])\}?/g, (_, a: string, c: string) => (c + ACCENT[a]).normalize("NFC"))
    .replace(/\\([uvHckr])(?:\s+|\s*\{)\\?([A-Za-z])\}?/g, (_, a: string, c: string) => (c + ACCENT[a]).normalize("NFC"))
    .replace(/\\(ss|ae|AE|oe|OE|aa|AA|o|O|l|L|i|j)(?![A-Za-z])\s?(?:\{\})?/g, (_, c: string) => LETTERS[c])
    .replace(/\\(?:emph|textit|textbf|textsc|text|url|href)\s*(?=\{)/g, "")
    .replace(/\\([&%$#_{}])/g, "$1").replace(/---/g, "—").replace(/--/g, "–").replace(/(?<!\\)~/g, " ").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
}

/** Reads {…} with nested braces, "…" or a bare word, and joins parts with #. */
function value(t: string, at: number, strings: Map<string, string>): [string, number] {
  let out = "", i = at;
  for (;;) {
    while (/\s/.test(t[i] ?? "")) i++;
    const open = t[i];
    if (open === "{" || open === '"') {
      let depth = 0;
      const from = ++i;
      for (; i < t.length; i++) {
        if (t[i] === "\\") i++;
        else if (t[i] === "{") depth++;
        else if (t[i] === "}" && depth > 0) depth--;
        else if ((open === "{" && t[i] === "}") || (open === '"' && t[i] === '"' && !depth)) break;
      }
      out += t.slice(from, i++);
    } else {
      const m = /^[^\s,#})]+/.exec(t.slice(i, i + 200));
      if (!m) return [out, i];
      out += strings.get(m[0].toLowerCase()) ?? m[0];
      i += m[0].length;
    }
    while (/\s/.test(t[i] ?? "")) i++;
    if (t[i] !== "#") return [out, i];
    i++;
  }
}

function bibNames(raw: string) {
  // "and" splits people, except inside braces: {Barnes and Noble}.
  const list: string[] = [];
  let depth = 0, cur = "";
  for (const w of raw.split(/(\s+)/)) {
    if (!depth && w.toLowerCase() === "and") {
      list.push(cur);
      cur = "";
      continue;
    }
    cur += w;
    depth += (w.match(/\{/g)?.length ?? 0) - (w.match(/\}/g)?.length ?? 0);
  }
  list.push(cur);
  return list.map((x) => x.trim()).filter((x) => x && x.toLowerCase() !== "others").map((x) => {
    // A name that is one single {…} belongs to an organisation.
    if (/^\{[^{}]*\}$/.test(x)) return untex(x).replace(/[,;]/g, " ").replace(/\s+/g, " ");
    const n = untex(x);
    if (n.includes(",")) {
      const p = n.split(",").map((y) => y.trim());
      return `${p[0]}, ${p.at(-1)}`;
    }
    const w = n.split(" ");
    if (w.length < 2) return n;
    let i = w.length - 1;
    while (i > 1 && /^\p{Ll}/u.test(w[i - 1])) i--;
    return `${w.slice(i).join(" ")}, ${w.slice(0, i).join(" ")}`;
  }).join("; ");
}

const BIB_KIND: Record<string, Kind> = { article: "article", incollection: "chapter", inbook: "chapter", inproceedings: "chapter", conference: "chapter", phdthesis: "thesis", mastersthesis: "thesis", thesis: "thesis", online: "web", electronic: "web", www: "web" };
function bibtex(t: string): Source[] {
  const out: Source[] = [];
  const strings = new Map(MONTHS.en.map((m, i) => [m.slice(0, 3).toLowerCase(), String(i + 1)]));
  const head = /@(\w+)\s*[{(]/g;
  for (let m = head.exec(t); m; m = head.exec(t)) {
    const type = m[1].toLowerCase();
    if (type === "comment" || type === "preamble") continue;
    let i = head.lastIndex;
    if (type !== "string") {
      const c = t.indexOf(",", i);
      if (c < 0) break;
      i = c + 1;
    }
    const f: Record<string, string> = {};
    for (;;) {
      const k = /^[\s,]*([\w:-]+)\s*=/.exec(t.slice(i, i + 300));
      if (!k) break;
      const [v, end] = value(t, i + k[0].length, strings);
      f[k[1].toLowerCase()] = v;
      i = end;
    }
    head.lastIndex = Math.max(i, head.lastIndex);
    if (type === "string") {
      for (const [k, v] of Object.entries(f)) strings.set(k, v);
      continue;
    }
    const g = (...keys: string[]) => untex(keys.map((k) => f[k]).find(Boolean) ?? "");
    const kind = BIB_KIND[type] ?? (type === "misc" && (f.url || /\\url/.test(f.howpublished ?? "")) ? "web" : "book");
    const date = /^\d{4}-\d{2}-\d{2}$/.test(g("date")) ? g("date") : "";
    const title = [g("title"), g("subtitle")].filter(Boolean).join(": ");
    if (!title) continue;
    out.push(source({
      kind, title, date: kind === "web" ? date : "", authors: bibNames(f.author ?? (kind === "book" ? (f.editor ?? "") : "")), editors: kind === "chapter" ? bibNames(f.editor ?? "") : "",
      year: g("year") || g("date").slice(0, 4), container: g("journal", "journaltitle", "booktitle", "organization"), publisher: g("publisher", "school", "institution"), place: g("address", "location"), edition: g("edition"),
      volume: g("volume"), issue: g("number", "issue"), pages: g("pages"), url: g("url") || (/https?:\/\/[^\s}]+/.exec(f.howpublished ?? "")?.[0] ?? ""), doi: g("doi"), accessed: /^\d{4}-\d{2}-\d{2}$/.test(g("urldate")) ? g("urldate") : "",
      degree: type === "mastersthesis" ? "Masterarbeit" : g("type"),
    }));
  }
  return out;
}

const RIS_KIND: Record<string, Kind> = { JOUR: "article", MGZN: "article", NEWS: "article", EJOUR: "article", CHAP: "chapter", CONF: "chapter", CPAPER: "chapter", ECHAP: "chapter", THES: "thesis", ELEC: "web", WEB: "web", BLOG: "web", ICOMM: "web" };
function ris(t: string): Source[] {
  return t.split(/^ER {2}-.*$/m).flatMap((block) => {
    const f: Record<string, string[]> = {};
    for (const m of block.matchAll(/^([A-Z][A-Z0-9]) {2}- ?(.*)$/gm)) if (m[2].trim()) (f[m[1]] ??= []).push(m[2].trim());
    const g = (...keys: string[]) => keys.map((k) => f[k]?.[0]).find(Boolean) ?? "";
    const title = g("TI", "T1", "CT", "BT");
    if (!f.TY || !title) return [];
    const kind = RIS_KIND[g("TY").toUpperCase()] ?? "book";
    const day = (x: string) => /^(\d{4})[/-](\d{2})[/-](\d{2})/.exec(x)?.slice(1, 4).join("-") ?? "";
    const pages = [g("SP"), g("EP")].filter(Boolean).join("–");
    return [source({
      kind, title, authors: (f.AU ?? f.A1 ?? []).join("; "), editors: kind === "chapter" ? (f.ED ?? f.A2 ?? []).join("; ") : "", year: /\d{4}/.exec(g("PY", "Y1", "DA"))?.[0] ?? "", date: kind === "web" ? day(g("DA", "Y1", "PY")) : "",
      container: kind === "book" || kind === "thesis" ? "" : g("T2", "JF", "JO", "JA", "BT"), publisher: g("PB"), place: g("CY"), edition: g("ET"), volume: g("VL"), issue: g("IS"), pages, url: g("UR"), doi: g("DO"), accessed: day(g("Y2")), degree: kind === "thesis" ? g("M3") : "",
    })];
  });
}
