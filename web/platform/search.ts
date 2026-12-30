import { catById, fold, TOOLS, type Tool } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { SEARCH_WORDS } from "@/lib/search-words";
import { AREAS, taskTool, type Area, type Task } from "./areas";
import { readTurn, SPOTS, turnTask } from "./spots";

/**
 * The search behind every field in plumari: tools, tasks and single functions in one ranking.
 * It reads a request the way people type it: in whole sentences, with typing errors, in either
 * language, with umlauts or without. What it is not sure about it says so, and what plumari cannot
 * do it does not pretend to find.
 */
export type Hit = { kind: "tool"; tool: Tool } | { kind: "task"; task: Task; area?: Area };
export type Found = {
  hits: Hit[];
  /** false: no hit fits everything that was typed, these are only the closest */
  sure: boolean;
  /** plumari knows what is meant, and does not have it */
  missing?: boolean;
};
/** How often and when something was opened from the search: id -> [times, last day]. */
export type Used = Record<string, [number, number]>;

/* Words --------------------------------------------------------------------- */
/** Common endings, so that "Farben" finds "Farbe" and "images" finds "image". */
const stem = (x: string) => (x.length > 4 ? x.replace(/(?:ern|en|er|es|e|n|s)$/, "") : x);
const split = (x: string) => fold(x).split(/[^\p{L}\p{N}#+]+/u).filter(Boolean);
/** "zaehlen" for "zählen". Both spellings are tried, because "Steuer" and "neue" have the same letters. */
const plain = (x: string) => x.replace(/ae/g, "a").replace(/oe/g, "o").replace(/(?<!q)ue/g, "u");

const set = (x: string) => new Set(x.split(" "));
/** Says nothing about what is wanted. */
const FILLER = set(
  "in im ins zu zum zur als am an fur fuer von vom nach aus auf bei der die das den dem des ein eine einen einem einer eines mein meine meinen meinem meiner dein deine und oder mit ohne bis wie was wo welche welcher welches ich du er sie es wir man mir mich dir uns bin bist ist sind kann kannst konnte konntest kan will mochte mochtest moechte muss soll sollte brauche brauch hatte gern gerne bitte mal eben schnell einfach mehrere einige paar zwei drei viele viel dieses diese diesen neu neue neuer neues neuen alle alles ganz ganze wieviel wieviele unter uber zwischen dass damit so hier da auch nur noch etwas online kostenlos gratis free app tool tools programm hilf hilfe funktion plumari " +
  "a an the to of for from with and or into two three several all as my your me i you it is are can could would like want need please some this that how do does what where which just help",
);
/** Helps to choose between two hits, but never rules one out. */
const SOFT = set(
  "anzahl bilden herausnehmen machen mache macht mach gemacht erstellen erstelle erstell erzeugen generieren anlegen bauen berechnen berechne ausrechnen rechne errechnen rausrechnen ermitteln herausfinden rausfinden rausfinde finden finde suchen suche holen hole herausholen rausholen bekommen andern andere verandern bearbeiten offnen offne anzeigen ansehen anschauen schauen nutzen starten zeigen zeig bringen setzen datei dateien generator rechner calculator dokument dokumente " +
  "make create generate build calculate compute work out find get change edit open show see use start file files document documents",
);
/** What people ask for and plumari does not have. Better a clear word than a wrong tool. */
const MISSING = /(?:^|\s)(?:unterschr\p{L}*|unterzeichn\p{L}*|(?:pdf )?signier\p{L}*|pdf signatur|sign pdf|ubersetz\p{L}*|uebersetz\p{L}*|translat\p{L}*|dolmetsch\p{L}*|wahrung\p{L}*|waehrung\p{L}*|wechselkurs\p{L}*|currency|exchange rate|dollar|usd|wetter\p{L}*|weather|karteikarte\p{L}*|flash ?cards?|(?:herunter|runter)lad\p{L}*|download\p{L}*|downloader|spotify|netflix|formular ausfullen|ausfullen)(?:\s|$)/u;
/** Before these a word's end means something else: "unterschreiben" is not "schreiben". */
const PREFIX = /^(?:unter|uber|ueber|ver|be|ent|er|zer|miss|vor|nach|ab|an|auf|aus|ein|mit|bei|um|zu|re|un|dis)$/;

const ADDED = /^(?:zusammen|heraus|raus|rein|ein|ab|auf|um)(?=\p{L}{5})/u;
/** One bare word that half the tools share, and what is meant by it. */
const PLAIN_WORD: Record<string, string> = { rechner: "calculator", rechnen: "calculator", calculator: "calculator", calc: "calculator", ausrechnen: "calculator", excel: "csv-json", text: "word-counter" };

export function searchTerms(q: string) {
  const all = split(q);
  const real = all.filter((x) => !FILLER.has(x) && !(x.length === 1 && /\p{L}/u.test(x)));
  // "Zahl zwischen 1 und 100", "Feiertage 2027": the numbers choose no tool.
  const words = real.filter((x) => !/^\d+$/.test(x));
  return words.length ? words : real.length ? real : all;
}

/* What can be found --------------------------------------------------------- */
type Entry = { id: string; hit: Hit; tool: Tool; name: string; /** words in the name */ long: number; pop: number; words: Map<string, number> };
type Index = { entries: Entry[]; words: string[]; known: Set<string>; stems: Set<string>; memo: Map<string, Way | null> };
/** How a typed word reaches the known ones: known word -> how well. A compound has several parts. */
type Way = { parts: Map<string, number>[]; q: number; /** each part alone also counts, for less */ loose?: boolean };

const put = (m: Map<string, number>, text: string, weight: number) => {
  for (const w of split(text)) {
    if (FILLER.has(w)) continue;
    for (const v of [w, plain(w)]) if (weight > (m.get(v) ?? 0)) m.set(v, weight);
  }
};
const nameLength = (x: string) => Math.max(1, split(x).filter((w) => !FILLER.has(w) && !SOFT.has(w)).length);
const index: Partial<Record<Locale, Index>> = {};
function indexOf(lang: Locale): Index {
  const old = index[lang];
  if (old) return old;
  const other = lang === "de" ? "en" : "de";
  const entries: Entry[] = TOOLS.map((tool) => {
    const words = new Map<string, number>();
    put(words, catById(tool.cat).name, 1);
    put(words, tool.desc[lang], 2);
    put(words, SEARCH_WORDS[tool.id] ?? "", 5);
    put(words, tool.keywords, 6);
    put(words, tool.name[other], 8);
    put(words, tool.name[lang], 10);
    return { id: tool.id, hit: { kind: "tool", tool }, tool, name: fold(tool.name[lang]), long: nameLength(tool.name[lang]), pop: tool.pop, words };
  });
  const task = (x: Task, area?: Area) => {
    const words = new Map<string, number>();
    const own = x.id.startsWith("at-");
    if (area) put(words, area.name[lang], 1);
    put(words, x.words ?? "", own ? 6 : 5);
    put(words, x.text[other], 5);
    put(words, x.text[lang], own ? 10 : 7);
    entries.push({ id: `task:${x.id}`, hit: { kind: "task", task: x, area }, tool: taskTool(x), name: fold(x.text[lang]), long: nameLength(x.text[lang]), pop: own ? 60 : 50, words });
  };
  SPOTS.forEach((x) => task(x));
  AREAS.forEach((a) => a.moments.forEach((m) => m.tasks.forEach((x) => task(x, a))));
  const known = new Set(entries.flatMap((e) => [...e.words.keys()]));
  return (index[lang] = { entries, known, words: [...known], stems: new Set([...known].map(stem)), memo: new Map() });
}

/* From a typed word to a known one ------------------------------------------ */
/** Letters missing, doubled, wrong or swapped, up to `max`. */
function typos(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    for (let j = 1; j <= b.length; j++) {
      now[j] = Math.min(last[j] + 1, now[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) now[j] = Math.min(now[j], before[j - 2] + 1);
    }
    before = last;
    last = now;
    if (Math.min(...now) > max) return max + 1;
  }
  return last[b.length];
}
const best = (m: Map<string, number>, w: string, q: number) => void (q > (m.get(w) ?? 0) && m.set(w, q));

/** The same word, its beginning, another ending, or a part of a longer one. */
function direct(x: Index, term: string): Map<string, number> {
  const out = new Map<string, number>();
  const root = stem(term);
  // "KI" is a word of its own, not the beginning of "Kilo".
  const small = term.length < 4 && x.known.has(term);
  for (const w of x.words) {
    if (small && !(w.startsWith(term) && w.length < term.length + 2)) continue;
    if (w === term) best(out, w, 1);
    else if (stem(w) === root && root.length > 2) best(out, w, 0.92);
    else if (w.startsWith(term)) best(out, w, 0.6 + 0.3 * (term.length / w.length));
    else if (term.length > 3 && w.endsWith(term)) best(out, w, 0.55);
    else if (root.length > 4 && stem(w).endsWith(root)) best(out, w, 0.55);
    else if (term.length > 6 && w.includes(root)) best(out, w, 0.45);
    else if (root.length > 3 && w.startsWith(root)) best(out, w, 0.7);
  }
  return out;
}
/** "datumsrechner" is made of two known words. */
function parts(x: Index, term: string): [string, string] | null {
  const is = (w: string) => w.length > 2 && !FILLER.has(w) && (x.known.has(w) || (w.length > 3 && x.stems.has(stem(w))));
  for (let i = term.length - 3; i > 2; i--) {
    const tail = term.slice(i);
    if (!is(tail)) continue;
    const front = term.slice(0, i);
    for (const f of [front, front.replace(/(?:es|en|s|n)$/, "")]) if (is(f)) return [f, tail];
  }
  return null;
}
function near(x: Index, term: string): Map<string, number> {
  const out = new Map<string, number>();
  const max = term.length > 6 ? 2 : term.length > 3 ? 1 : 0;
  // "jsn": one letter left out of a short word, with both ends right.
  if (term.length === 3) for (const w of x.words) if (w.length === 4 && w[0] === term[0] && w[3] === term[2] && typos(term, w, 1) === 1) best(out, w, 0.5);
  if (!max) return out;
  let least = max + 1;
  const all: [string, number][] = [];
  for (const w of x.words) {
    // Words that say little are no reason to read an error into another one: "hören" is not "holen".
    if (w.length < 4 || SOFT.has(w)) continue;
    let d = typos(term, w, max);
    // Still typing: the beginning of a longer word, with one error in it.
    if (d > max && term.length > 5 && w.length > term.length && w[0] === term[0] && typos(term, w.slice(0, term.length), 1) <= 1) d = max;
    // Short words differ by one letter without being errors: "hund" is not "rund".
    if (d > max || ((term.length < 6 || d > 1) && w[0] !== term[0]) || (term.length < 7 && w.length < term.length) || (term.length < 5 && w.length === term.length && [...w].sort().join() !== [...term].sort().join())) continue;
    all.push([w, d]);
    least = Math.min(least, d);
  }
  for (const [w, d] of all) best(out, w, 0.75 - 0.12 * d - (d > least ? 0.05 : 0));
  return out;
}
function wayOf(x: Index, term: string): Way | null {
  const had = x.memo.get(term);
  if (had !== undefined) return had;
  const find = (): Way | null => {
    const d = direct(x, term);
    if (plain(term) !== term) for (const [w, v] of direct(x, plain(term))) best(d, w, v);
    if (d.size) return { parts: [d], q: 1 };
    for (const t of new Set([term, plain(term)])) {
      const two = parts(x, t);
      // In "Datumsrechner" only the first half says something.
      if (two && SOFT.has(two[1])) return { parts: [direct(x, two[0])], q: 0.95 };
      if (two) return { parts: two.map((p) => direct(x, p)), q: 0.85, loose: !PREFIX.test(two[0]) };
    }
    // "einscannen" is "scannen", "umsortieren" is "sortieren".
    const bare = term.replace(ADDED, "");
    if (bare !== term && bare.length > 4) {
      const m = direct(x, bare);
      if (m.size) return { parts: [m], q: 0.85 };
    }
    const close = near(x, term);
    if (close.size) return { parts: [close], q: 1 };
    // "Quellenverzeichniss": one half is known, the other nearly.
    for (let i = 4; i <= term.length - 6; i++) {
      const front = term.slice(0, i);
      if (!x.known.has(front) || PREFIX.test(front)) continue;
      const tail = near(x, term.slice(i));
      if (tail.size) return { parts: [direct(x, front), tail], q: 0.75, loose: true };
    }
    // The end of a German compound says what it is: a "Handyfoto" is a photo.
    for (let i = 3; i <= term.length - 4; i++) {
      const tail = term.slice(i);
      if (!PREFIX.test(term.slice(0, i)) && (x.known.has(tail) || (tail.length > 4 && x.stems.has(stem(tail))))) return { parts: [direct(x, tail)], q: 0.6 };
    }
    return null;
  };
  const way = find();
  if (x.memo.size > 500) x.memo.clear();
  x.memo.set(term, way);
  return way;
}
const top = (e: Entry, m: Map<string, number>) => {
  let v = 0;
  for (const [w, q] of m) v = Math.max(v, (e.words.get(w) ?? 0) * q);
  return v;
};
function fits(e: Entry, w: Way): number {
  const each = w.parts.map((p) => top(e, p));
  const all = each.every(Boolean) ? (each.reduce((a, b) => a + b, 0) / each.length) * w.q : 0;
  return Math.max(all, w.loose ? Math.max(...each) * 0.5 : 0);
}

/* The search ---------------------------------------------------------------- */
const DAY = 86_400_000;
export const today = () => Math.floor(Date.now() / DAY);
/** What someone uses often comes first among equals. It fades within weeks. */
const habit = (u: Used[string] | undefined) => (u ? Math.min(3, Math.log2(1 + u[0])) * Math.pow(0.5, Math.max(0, today() - u[1]) / 30) : 0);

/** Tools that do it better than the converter for this one pair. */
const DEDICATED: Record<string, string> = { "video-gif": "video-to-gif", "image-pdf": "pdf-merge", "table-json": "csv-json" };

export function find(q: string, lang: Locale, used: Used = {}, max = 6): Found {
  const words = split(q);
  if (!words.length) return { hits: [], sure: true };
  if (MISSING.test(` ${words.join(" ")} `)) return { hits: [], sure: true, missing: true };
  const x = indexOf(lang);
  const terms = [...new Set(searchTerms(q))];
  const hard = terms.filter((t) => !SOFT.has(t) && !SOFT.has(plain(t)));
  const must = hard.length ? hard : terms;
  const soft = hard.length ? terms.filter((t) => !hard.includes(t)) : [];

  const ways = must.map((t) => wayOf(x, t));
  // A rare word says more than one that half the tools share.
  const scored = ways.map((w) => {
    if (!w) return null;
    const each = x.entries.map((e) => fits(e, w));
    return { each, rare: Math.log(1 + x.entries.length / Math.max(1, each.filter((v) => v > 2).length)) };
  });
  const extra = soft.map((t) => wayOf(x, t));
  const tools = new Map(x.entries.map((e, i) => [e.id, i]));
  const whole = must.join(" ");
  const list = x.entries.map((e, i) => {
    let score = 0, met = 0;
    for (const s of scored) if (s?.each[i]) { score += s.each[i] * s.rare; met++; }
    if (!met) return { e, score: 0, met };
    for (const w of extra) if (w) score *= 1 + fits(e, w) * 0.03;
    // "Farbe" means the colour tool, not one thing out of many that can be done with colours.
    score *= 0.75 + 0.25 * Math.min(1, met / e.long);
    // Only where the tool itself goes by that word: "SHA-256" is a function of a tool with another name.
    if (must.length === 1 && e.hit.kind === "task" && (scored[0]?.each[tools.get(e.tool.id) ?? -1] ?? 0) > 6.5) score *= 0.7;
    if (PLAIN_WORD[whole] === e.id) score += 25;
    if (e.name === whole || e.name === fold(q.trim())) score += 12;
    else if (e.name.startsWith(whole) && whole.length > 1) score += 5;
    return { e, score: score + e.pop / 40 + habit(used[e.id]) * 2, met };
  });
  const full = list.filter((r) => r.met === must.length);
  const sure = full.length > 0;
  // Without a full hit: what fits most of it, but never only a word that says little.
  const most = Math.max(0, ...list.map((r) => r.met));
  const pool = (sure ? full : most && must.length < 6 ? list.filter((r) => r.met === most && r.score > 9) : []).sort((a, b) => b.score - a.score);
  const bar = (pool[0]?.score ?? 0) * (sure ? (must.length > 1 ? 0.3 : 0.4) : 0.6);

  const hits: Hit[] = [];
  const seen = new Set<string>();
  const first = pool[0]?.score ?? 0;
  const add = (hit: Hit, score = Infinity) => {
    const id = hit.kind === "tool" ? hit.tool.id : hit.task.id;
    const tool = hit.kind === "tool" ? hit.tool.id : hit.task.tool;
    if (seen.has(id)) return;
    // Two letters are only the start of a word, too little for a whole sentence.
    if (hit.kind === "task" && hit.area && must.some((t) => t.length < 3 && !x.known.has(t))) return;
    // A sentence about daily life helps only when it fits as well as the tools.
    if (hit.kind === "task" && hit.area && hits.length && score < first * (must.length > 1 ? 0.35 : 0.55)) return;
    // A task that would only open a tool shown anyway says nothing new. Nor does the tool after its own function.
    const bare = hit.kind === "task" && !hit.task.flow && !Object.keys(hit.task.set ?? {}).length;
    if (bare && seen.has(tool)) return;
    if (hit.kind === "tool" && (seen.has(`as ${tool}`) || (seen.has(`in ${tool}`) && must.length > 1 && score < first * 0.8))) return;
    seen.add(id);
    if (hit.kind === "task" && !hit.task.flow) seen.add(`${bare ? "as" : "in"} ${tool}`);
    hits.push(hit);
  };
  const turn = readTurn(q);
  if (turn) {
    const own = TOOLS.find((t) => t.id === DEDICATED[`${turn.kind}-${turn.to}`]);
    if (own) add({ kind: "tool", tool: own });
    add({ kind: "task", task: turnTask(turn) });
  }
  // Two formats are a clear request, so beside it only what fits everything.
  if (!turn || sure) for (const r of pool) if (r.score >= bar) add(r.e.hit, r.score);
  return { hits: hits.slice(0, sure || turn ? max : 3), sure: sure || !!turn };
}

/** Only the tools, for lists that show nothing else. */
export function searchTools(q: string, lang: Locale, pool: Tool[] = TOOLS): Tool[] {
  if (!q.trim()) return pool;
  const f = find(q, lang, {}, 99);
  return f.sure ? toolsOf(f, pool) : [];
}
/** When nothing fits every word: the closest tools. Shown as a guess, not as a hit. */
export function searchNear(q: string, lang: Locale, pool: Tool[] = TOOLS): Tool[] {
  const f = find(q, lang, {}, 99);
  return f.sure ? [] : toolsOf(f, pool);
}
const toolsOf = (f: Found, pool: Tool[]) => [...new Set(f.hits.map((h) => (h.kind === "tool" ? h.tool : taskTool(h.task))))].filter((t) => pool.includes(t));
