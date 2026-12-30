import { evaluate, formatValue, type Line } from "@/apps/notes-calc/engine";
import { addMonths, day, DAY, easter, isoWeek } from "@/apps/date/lib";
import { fromWall, toWall } from "@/apps/time/lib";
import { convert, QS } from "@/apps/units/lib";
import { parseConversion, parseQuantity, type Parsed } from "@/apps/units/parse";
import type { CatId } from "@/lib/catalog";
import { parseColor, rgbToHsl, toHex } from "@/lib/color";
import type { Locale } from "@/lib/i18n";
import { parseNum } from "@/lib/number";

/**
 * Answers right in the search field: a sum, a measurement, the time elsewhere, days until a date,
 * a colour. Nobody checks such an answer, so the rule is: understand every word, or say nothing.
 */
export type Answer = {
  /** what is shown big, and copied */
  value: string;
  /** what was understood, or what else is worth knowing */
  note: string;
  cat: CatId;
  /** the tool for more */
  tool: string;
  swatch?: string;
};
type Env = { now?: Date; zone?: string };

export function answer(raw: string, lang: Locale, env: Env = {}): Answer | null {
  const t = raw.trim().replace(/\u00a0/g, " ").replace(/\s+/g, (x) => (x.includes("\n") ? "\n" : " "));
  if (t.length < 2 || t.length > 120 || t.includes("\n")) return null;
  const now = env.now ?? new Date();
  const zone = env.zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const all = (x: string) => color(x) ?? clock(x, lang, now, zone) ?? days(x, lang, now) ?? measure(x, lang) ?? money(x, lang) ?? share(x, lang) ?? sum(x, lang, now);
  const short = asked(t);
  return all(t) ?? (short === t ? null : all(short)) ?? one(t, lang);
}

/** The request without the question around it: "Was ist 19 % von 250?" is "19 % von 250". */
function asked(t: string) {
  return t
    .replace(/\s*[?!]+$/, "")
    .replace(/^(?:sag mir |rechne |berechne |bitte |calculate |compute |tell me )+(?:mir |aus )?/i, "")
    .replace(/^(?:was|wie ?viel(?:e)?) (?:ist|sind|macht|machen|ergibt|ergeben|waren?|wären?) (?=.*\d)/i, "")
    .replace(/^(?:what is|what's|what are|how much is|how much are|how many are) (?=.*\d)/i, "")
    .replace(/^wie ?viele? (\p{L}+) sind (\d[\d.,]*) (\p{L}+)$/iu, "$2 $3 in $1")
    .replace(/^how many (\p{L}+) (?:is|are|in) (?:an?|(\d[\d.,]*)) (\p{L}+)$/iu, (_, to, n, from) => `${n ?? 1} ${from} in ${to}`)
    .replace(/^(\d[\d.,]*)\s?(?:%|prozent|percent) (?:rabatt|nachlass|skonto|off|discount) (?:auf|von|on|of|off)?\s*(\d[\d.,]*)\s?(€|euro|eur|\$|£)?$/i, "$2 $3 - $1%")
    .replace(/^(\d[\d.,]*)\s?(€|euro|eur|\$|£)? (?:mit|minus|with|less) (\d[\d.,]*)\s?(?:%|prozent|percent)(?: (?:rabatt|nachlass|skonto|off|discount))?$/i, "$1 $2 - $3%")
    .replace(/^(\d[\d.,]*)\s?(?:€|euro|eur)? (netto|brutto) (?:in|zu|nach) (?!\2)(?:netto|brutto)$/i, "$1 $2")
    .replace(/(\d)\s*(?:hoch|to the power of)\s*(?=-?\d)/gi, "$1^")
    .replace(/\b(?:quadratwurzel|square root)\b(?: aus| von| of)?/gi, "wurzel aus")
    .trim();
}
/** "Zoll in cm" without a number asks how much one is. */
function one(t: string, lang: Locale): Answer | null {
  if (/\d/.test(t)) return null;
  const q = `1 ${t.replace(/\s*[?!]+$/, "")}`;
  return parseConversion(q) ? measure(q, lang) : null;
}

/* Colours ------------------------------------------------------------------ */
function color(t: string): Answer | null {
  const c = /^(#|rgb|hsl|oklch)/i.test(t) ? parseColor(t) : null;
  if (!c) return null;
  const { h, s, l } = rgbToHsl(c);
  const hsl = `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
  const rgb = `rgb(${Math.round(c.r)} ${Math.round(c.g)} ${Math.round(c.b)})`;
  const hex = toHex(c);
  const given = t.startsWith("#");
  return { value: given ? rgb : hex, note: given ? hsl : rgb, cat: "design", tool: "color-converter", swatch: hex };
}

/* Times elsewhere ---------------------------------------------------------- */
/** Names that differ from the time zone's own city, and cities that have no zone of their own. */
const CITIES: Record<string, string> = {
  "new york": "America/New_York", nyc: "America/New_York", washington: "America/New_York", boston: "America/New_York", miami: "America/New_York", atlanta: "America/New_York", philadelphia: "America/New_York",
  "san francisco": "America/Los_Angeles", seattle: "America/Los_Angeles", "las vegas": "America/Los_Angeles", "san diego": "America/Los_Angeles", kalifornien: "America/Los_Angeles", california: "America/Los_Angeles",
  dallas: "America/Chicago", houston: "America/Chicago", austin: "America/Chicago", montreal: "America/Toronto", ottawa: "America/Toronto", "rio de janeiro": "America/Sao_Paulo", rio: "America/Sao_Paulo", "são paulo": "America/Sao_Paulo",
  mexiko: "America/Mexico_City", "mexiko-stadt": "America/Mexico_City", havanna: "America/Havana",
  deutschland: "Europe/Berlin", germany: "Europe/Berlin", münchen: "Europe/Berlin", munich: "Europe/Berlin", hamburg: "Europe/Berlin", frankfurt: "Europe/Berlin", köln: "Europe/Berlin", cologne: "Europe/Berlin", österreich: "Europe/Vienna", austria: "Europe/Vienna", wien: "Europe/Vienna", schweiz: "Europe/Zurich", switzerland: "Europe/Zurich", zürich: "Europe/Zurich",
  rom: "Europe/Rome", mailand: "Europe/Rome", milan: "Europe/Rome", prag: "Europe/Prague", warschau: "Europe/Warsaw", brüssel: "Europe/Brussels", lissabon: "Europe/Lisbon", kopenhagen: "Europe/Copenhagen", moskau: "Europe/Moscow", athen: "Europe/Athens", bukarest: "Europe/Bucharest", kiew: "Europe/Kyiv", kyjiw: "Europe/Kyiv", kyiv: "Europe/Kyiv", barcelona: "Europe/Madrid", england: "Europe/London", edinburgh: "Europe/London", genf: "Europe/Zurich", geneva: "Europe/Zurich",
  tokio: "Asia/Tokyo", japan: "Asia/Tokyo", osaka: "Asia/Tokyo", peking: "Asia/Shanghai", beijing: "Asia/Shanghai", china: "Asia/Shanghai", hongkong: "Asia/Hong_Kong", singapur: "Asia/Singapore", singapore: "Asia/Singapore", indien: "Asia/Kolkata", india: "Asia/Kolkata", delhi: "Asia/Kolkata", "neu-delhi": "Asia/Kolkata", "new delhi": "Asia/Kolkata", mumbai: "Asia/Kolkata", bangalore: "Asia/Kolkata", südkorea: "Asia/Seoul", "abu dhabi": "Asia/Dubai", "tel aviv": "Asia/Jerusalem", hanoi: "Asia/Bangkok", bali: "Asia/Makassar", kathmandu: "Asia/Kathmandu", teheran: "Asia/Tehran", bagdad: "Asia/Baghdad",
  kairo: "Africa/Cairo", kapstadt: "Africa/Johannesburg", "cape town": "Africa/Johannesburg", neuseeland: "Pacific/Auckland", "new zealand": "Pacific/Auckland", wellington: "Pacific/Auckland", canberra: "Australia/Sydney", hawaii: "Pacific/Honolulu",
  utc: "UTC", gmt: "UTC",
};
let zones: Map<string, string> | null = null;
function zoneOf(name: string) {
  const n = name.toLowerCase().trim();
  if (Object.hasOwn(CITIES, n)) return CITIES[n];
  zones ??= new Map((typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : []).filter((z) => /^(Africa|America|Asia|Australia|Europe|Pacific|Atlantic|Indian)\//.test(z)).map((z) => [z.split("/").pop()!.replace(/_/g, " ").toLowerCase(), z]));
  return zones.get(n) ?? null;
}
const titled = (s: string) => (/^(utc|gmt|nyc)$/i.test(s) ? s.toUpperCase() : s.replace(/(^|[\s-])(\p{L})/gu, (m) => m.toUpperCase()).replace(/\bDe\b/g, "de"));

function clock(t: string, lang: Locale, now: Date, zone: string): Answer | null {
  const de = lang === "de";
  const today = toWall(now, zone).slice(0, 10);
  const say = (d: Date, z: string) => {
    const w = toWall(d, z);
    const off = Math.round((Date.parse(w.slice(0, 10)) - Date.parse(today)) / DAY);
    const time = new Intl.DateTimeFormat(lang, { timeZone: z, hour: "2-digit", minute: "2-digit" }).format(d);
    const when = off === 0 ? "" : off === 1 ? (de ? " am nächsten Tag" : " the next day") : off === -1 ? (de ? " am Tag davor" : " the day before") : "";
    return { time: de ? `${time} Uhr` : time, when };
  };
  const asked = /^(?:wie sp(?:ä|ae)t ist es (?:gerade |jetzt )?in|wie ?viel uhr ist es (?:gerade |jetzt )?in|(?:aktuelle )?uhrzeit(?: in)?|zeit in|time in|what time is it in|current time in)\s+(.+?)\s*\??$/i.exec(t);
  const behind = asked ? null : /^(\p{L}[\p{L}\s-]+?) (?:uhrzeit|zeit|time)$/iu.exec(t);
  const where = (asked ?? behind)?.[1];
  if (where) {
    const z = zoneOf(where);
    if (!z) return null;
    const x = say(now, z);
    return { value: x.time, note: `${de ? "Jetzt in" : "Now in"} ${titled(where)}${x.when}`, cat: "everyday", tool: "timezone" };
  }
  const m = /^(\d{1,2})(?:[:.](\d{2}))?\s*(uhr|h|am|pm|a\.m\.|p\.m\.)?\s+(?:(?:in|von|zeit)\s+)?(.+?)\s*\??$/i.exec(t);
  if (!m || (!m[2] && !m[3])) return null;
  const half = m[3]?.[0].toLowerCase();
  let h = +m[1];
  if (half === "a" || half === "p") {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (half === "p" ? 12 : 0);
  }
  const min = +(m[2] ?? 0);
  if (h > 23 || min > 59) return null;
  // "15 Uhr New York" or "15 Uhr Berlin in Tokio"
  const [from, to] = m[4].split(/\s+(?:in|nach|to)\s+/i);
  const zf = zoneOf(from);
  const zt = to === undefined ? zone : zoneOf(to);
  if (!zf || !zt) return null;
  const wall = `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  const at = fromWall(`${toWall(now, zf).slice(0, 10)}T${wall}`, zf);
  // An hour that is skipped when the clocks change does not exist there.
  if (!at || !toWall(at, zf).endsWith(wall)) return null;
  const base = toWall(at, zf).slice(0, 10);
  const there = say(at, zf).time;
  const w = toWall(at, zt).slice(0, 10);
  const shift = w === base ? "" : w > base ? (de ? " am nächsten Tag" : " the next day") : de ? " am Tag davor" : " the day before";
  const value = `${say(at, zt).time}${shift}`;
  const place = titled(from);
  if (to !== undefined) return { value, note: de ? `in ${titled(to)}, wenn es in ${place} ${there} ist` : `in ${titled(to)} when it is ${there} in ${place}`, cat: "everyday", tool: "timezone" };
  // People mean both by "15 Uhr New York", so the other way round stands next to it.
  const back = fromWall(`${today}T${wall}`, zone);
  const other = back ? say(back, zf) : null;
  return {
    value,
    note: de ? `bei dir, wenn es in ${place} ${there} ist${other ? `. Um ${there} bei dir ist es dort ${other.time}${other.when}` : ""}` : `for you when it is ${there} in ${place}${other ? `. At ${there} for you it is ${other.time}${other.when} there` : ""}`,
    cat: "everyday",
    tool: "timezone",
  };
}

/* Days --------------------------------------------------------------------- */
const MONTHS = ["jan", "feb", "mär", "apr", "mai", "jun", "jul", "aug", "sep", "okt", "nov", "dez"];
const MONTHS_EN = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const real = (y: number, m: number, d: number) => {
  const x = day(y, m, d);
  return new Date(x).getUTCMonth() === m - 1 && new Date(x).getUTCDate() === d ? x : NaN;
};
const month = (w: string) => {
  const s = w.toLowerCase().replace("ae", "ä");
  const full = [..."januar februar märz april mai juni juli august september oktober november dezember january february march april may june july august september october november december".split(" ")];
  if (!full.some((f) => f === s) && !(s.length === 3 && (MONTHS.includes(s) || MONTHS_EN.includes(s)))) return 0;
  const k = s.slice(0, 3);
  return (MONTHS.indexOf(k) >= 0 ? MONTHS.indexOf(k) : MONTHS_EN.indexOf(k)) + 1;
};
const FEASTS: [RegExp, (y: number) => number][] = [
  [/^(heiligabend|heilig abend|christmas eve)$/, (y) => day(y, 12, 24)],
  [/^(weihnachten|christmas|xmas)$/, (y) => day(y, 12, 25)],
  [/^(silvester|new year'?s eve)$/, (y) => day(y, 12, 31)],
  [/^(neujahr|new year|new year'?s day)$/, (y) => day(y, 1, 1)],
  [/^(karfreitag|good friday)$/, (y) => easter(y) - 2 * DAY],
  [/^(ostern|ostersonntag|easter|easter sunday)$/, easter],
  [/^(himmelfahrt|christi himmelfahrt|ascension day)$/, (y) => easter(y) + 39 * DAY],
  [/^(pfingsten|pfingstsonntag|pentecost)$/, (y) => easter(y) + 49 * DAY],
  [/^(halloween)$/, (y) => day(y, 10, 31)],
  [/^(nikolaus)$/, (y) => day(y, 12, 6)],
];
/** A date as people type it. Without a year it is the next one, or the last one when looking back. */
function dateOf(s: string, today: number, back: boolean, lang: Locale): number {
  const w = s.toLowerCase().trim().replace(/^(?:zum|zu|den|dem|the)\s+/, "");
  const y = new Date(today).getUTCFullYear();
  const near = (f: (y: number) => number) => {
    const x = f(y);
    if (back ? x <= today : x >= today) return x;
    // 29 February: look for the next year that has one.
    for (let i = 1; i < 9; i++) if (!isNaN(f(y + (back ? -i : i)))) return f(y + (back ? -i : i));
    return NaN;
  };
  const year = (v: string) => (v.length === 2 ? 2000 + +v : +v);
  for (const [re, f] of FEASTS) if (re.test(w)) return near(f);
  let m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(w);
  if (m) return real(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})\.\s?(\d{1,2})\.?(?:\s?(\d{4}|\d{2}))?$/.exec(w);
  if (m) return m[3] ? real(year(m[3]), +m[2], +m[1]) : near((v) => real(v, +m![2], +m![1]));
  // In English 3/15 is clear, 3/4 is not. Then better no answer.
  m = lang === "en" ? /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/.exec(w) : null;
  if (m) {
    const [a, b] = [+m[1], +m[2]];
    if (a <= 12 && b <= 12 && a !== b) return NaN;
    const [mo, d] = a > 12 ? [b, a] : [a, b];
    return m[3] ? real(+m[3], mo, d) : near((v) => real(v, mo, d));
  }
  const a = /^(\d{1,2})(?:\.|st|nd|rd|th)?\s(?:of\s)?(\p{L}+)\.?(?:,?\s(\d{4}))?$/u.exec(w);
  const b = /^(\p{L}+)\.?\s(\d{1,2})(?:st|nd|rd|th)?(?:,?\s(\d{4}))?$/u.exec(w);
  const [d, mo, yr] = a ? [+a[1], month(a[2]), a[3]] : b ? [+b[2], month(b[1]), b[3]] : [0, 0, ""];
  return mo ? (yr ? real(+yr, mo, d) : near((v) => real(v, mo, d))) : NaN;
}

function days(t: string, lang: Locale, now: Date): Answer | null {
  const de = lang === "de";
  const today = day(now.getFullYear(), now.getMonth() + 1, now.getDate());
  const long = (x: number) => new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(x);
  const m = /^(?:wie viele?\s+|wieviele?\s+|how many\s+|wie lange?\s+|how long\s+)?(?:(?:tage?|days?)\s+)?(?:sind es\s+|ist es\s+|dauert es\s+|is it\s+|are left\s+)?(?:noch\s+)?(bis|until|till|to|seit|since)\s+(.+?)\s*\??$/i.exec(t);
  // "until" alone is an ordinary word, so without "days" only a clear date counts, which dateOf makes sure of.
  if (m) {
    const back = /^(seit|since)$/i.test(m[1]);
    const x = dateOf(m[2], today, back, lang);
    if (isNaN(x)) return null;
    const n = Math.round((x - today) / DAY) * (back ? -1 : 1);
    if (n < 0) return null;
    const weeks = n >= 14 ? (de ? `, das sind ${Math.floor(n / 7)} Wochen${n % 7 ? ` und ${n % 7} ${n % 7 === 1 ? "Tag" : "Tage"}` : ""}` : `, that is ${Math.floor(n / 7)} weeks${n % 7 ? ` and ${n % 7} ${n % 7 === 1 ? "day" : "days"}` : ""}`) : "";
    return { value: n === 0 ? (de ? "heute" : "today") : `${n} ${de ? (n === 1 ? "Tag" : "Tage") : n === 1 ? "day" : "days"}`, note: `${back ? (de ? "seit" : "since") : de ? "bis" : "until"} ${long(x)}${weeks}`, cat: "everyday", tool: "date-diff" };
  }
  // "Wann ist Ostern?": the day itself is wanted. Only feasts, whose names leave no doubt.
  const feast = /^(?:wann (?:ist|sind|war)|when is|an welchem tag ist)\s+(?:dieses jahr |nächstes jahr )?(.+?)(?:\s+(\d{4}))?\s*\??$/i.exec(t);
  if (feast && !/jahr /i.test(t)) {
    const f = FEASTS.find(([re]) => re.test(feast[1].toLowerCase()));
    if (!f) return null;
    const x = feast[2] ? f[1](+feast[2]) : dateOf(feast[1], today, false, lang);
    const n = Math.round((x - today) / DAY);
    return { value: long(x), note: n === 0 ? (de ? "heute" : "today") : n > 0 ? (de ? `in ${n} ${n === 1 ? "Tag" : "Tagen"}` : `in ${n} ${n === 1 ? "day" : "days"}`) : de ? `vor ${-n} ${n === -1 ? "Tag" : "Tagen"}` : `${-n} ${n === -1 ? "day" : "days"} ago`, cat: "everyday", tool: "date-diff" };
  }
  if (/^(?:heute|datum heute|heutiges datum|welche[rsn]? (?:tag|datum) (?:ist|haben wir)(?: heute)?|today|what day is it(?: today)?|today'?s date|what is today'?s date)\s*\??$/i.test(t))
    return { value: long(today), note: `${de ? "KW" : "Week"} ${isoWeek(today).week}`, cat: "everyday", tool: "date-diff" };
  if (/^(?:(?:welche|aktuelle|heutige) (?:kw|kalenderwoche)(?: (?:ist|haben wir))?(?: (?:heute|gerade|jetzt|es))?|(?:kw|kalenderwoche) heute|(?:what|which|current) (?:calendar )?week(?: number)?(?: is it)?)\s*\??$/i.test(t))
    return { value: `${de ? "KW" : "Week"} ${isoWeek(today).week}`, note: long(today), cat: "everyday", tool: "date-diff" };
  // "Tage zwischen 1.3. und 5.4."
  const two = /^(?:wie viele?\s+|wieviele?\s+|how many\s+)?(?:tage|days)\s+(?:sind |liegen |are )?(?:zwischen|between)\s+(?:dem )?(.+?)\s+(?:und|and)\s+(?:dem )?(.+?)\s*\??$/i.exec(t);
  if (two) {
    const a = dateOf(two[1], today, false, lang);
    let b = dateOf(two[2], today, false, lang);
    // Without a year the second date is the next one after the first.
    if (b < a && !/\d{4}/.test(two[2])) b = dateOf(two[2], a, false, lang);
    if (isNaN(a) || isNaN(b) || b < a) return null;
    const n = Math.round((b - a) / DAY);
    return { value: `${n} ${de ? (n === 1 ? "Tag" : "Tage") : n === 1 ? "day" : "days"}`, note: `${long(a)} ${de ? "bis" : "to"} ${long(b)}`, cat: "everyday", tool: "date-diff" };
  }
  const k = /^(?:kw|kalenderwoche|week|calendar week)(?:\s?(\d{1,2})(?:[\s/]+(\d{4}))?)?$/i.exec(t);
  if (k) {
    if (!k[1]) return /week$/i.test(t) && !/calendar/i.test(t) ? null : { value: `${de ? "KW" : "Week"} ${isoWeek(today).week}`, note: long(today), cat: "everyday", tool: "date-diff" };
    const thisYear = new Date(today + (4 - (new Date(today).getUTCDay() || 7)) * DAY).getUTCFullYear();
    const y = k[2] ? +k[2] : thisYear;
    const jan4 = day(y, 1, 4);
    const mon = jan4 - ((new Date(jan4).getUTCDay() || 7) - 1) * DAY + (+k[1] - 1) * 7 * DAY;
    if (+k[1] < 1 || isoWeek(mon).week !== +k[1]) return null;
    const short = (x: number) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(x);
    return { value: `${short(mon)} ${de ? "bis" : "to"} ${short(mon + 6 * DAY)}`, note: `${de ? "Montag bis Sonntag, KW" : "Monday to Sunday, week"} ${+k[1]} ${y}`, cat: "everyday", tool: "date-diff" };
  }
  // "heute in 3 Monaten", "in 90 Tagen": the deadline itself is wanted.
  const inn = /^(?:welche[rs]? (?:tag|datum) ist\s+|what (?:day|date) is(?: it)?\s+)?(?:heute\s+)?in\s+(\d{1,4})\s+(tag(?:en)?|wochen?|monat(?:en)?|jahr(?:en)?|days?|weeks?|months?|years?)$/i.exec(t);
  if (inn) {
    const n = +inn[1];
    const u = inn[2][0].toLowerCase();
    const x = u === "t" || u === "d" ? today + n * DAY : u === "w" ? today + n * 7 * DAY : addMonths(today, u === "m" ? n : 12 * n);
    return { value: long(x), note: t, cat: "everyday", tool: "date-diff" };
  }
  return null;
}

/* Measurements ------------------------------------------------------------- */
/** Short unit names as they stand after a number: [German, English] where they differ. */
const SHORT: Record<string, string | [string, string]> = {
  in: ["Zoll", "in"], ft: ["Fuß", "ft"], yd: ["Yard", "yd"], mi: ["Meilen", "miles"], nmi: ["Seemeilen", "nautical miles"], pfd: ["Pfund (zu 500 g)", "German pounds"], st: "st", C: "°C", F: "°F",
  m3: "m³", tsp: ["TL", "tsp"], tbsp: ["EL", "tbsp"], cup: ["Tassen (US)", "cups"], floz: ["fl oz", "fl oz"], gal: ["Gallonen (US)", "gallons (US)"], cm2: "cm²", m2: "m²", km2: "km²", ft2: ["Quadratfuß", "sq ft"], ac: ["Acres", "acres"], a: "a",
  kmh: "km/h", kn: ["Knoten", "knots"], d: ["Tage", "days"], wk: ["Wochen", "weeks"], mo: ["Monate", "months"], yr: ["Jahre", "years"], l100: "l/100 km", kml: "km/l", mpg: "mpg (US)",
};
const short = (q: string, id: string, lang: Locale) => {
  if (id === "ms") return q === "speed" ? "m/s" : "ms";
  const s = SHORT[id] ?? id;
  return typeof s === "string" ? s : s[lang === "de" ? 0 : 1];
};
/** As exact as someone at a stove or a drawing needs, never a rounded zero. */
const near = (v: number, lang: Locale) => {
  const whole = Math.trunc(Math.abs(v)).toString().length;
  return new Intl.NumberFormat(lang, v !== 0 && Math.abs(v) < 0.1 ? { maximumSignificantDigits: 4 } : { maximumFractionDigits: Math.max(2, 5 - whole) }).format(v);
};
function measure(t: string, lang: Locale): Answer | null {
  const feet = /^(\d)\s?(?:'|′|’|ft|fuß)\s?(\d{1,2})\s?(?:"|″|”|''|in|zoll)?$/i.exec(t);
  if (feet && +feet[2] < 12) return { value: `${near((+feet[1] * 12 + +feet[2]) * 2.54, lang)} cm`, note: t, cat: "calc", tool: "unit-converter" };
  const p: Parsed | null = parseConversion(t) ?? parseQuantity(t);
  const q = p && p.from !== p.to ? QS.find((x) => x.id === p.q) : undefined;
  if (!p || !q) return null;
  const n = parseNum(p.value, lang);
  // Nothing is colder than absolute zero, and only temperatures go below nought.
  if (p.q === "temp" ? convert(q, n, p.from, "K") < 0 : n < 0) return null;
  const v = convert(q, n, p.from, p.to);
  if (!Number.isFinite(v)) return null;
  return { value: `${near(v, lang)} ${short(p.q, p.to, lang)}`, note: t, cat: "calc", tool: "unit-converter" };
}

/* Percent and VAT ---------------------------------------------------------- */
const NUMBER = String.raw`(\d[\d.,' ]*)`;
function share(t: string, lang: Locale): Answer | null {
  const m =
    new RegExp(`^(?:wie ?viel(?:e)? (?:prozent|%) (?:sind|ist) )?${NUMBER} (?:von|of|out of) ${NUMBER}(?: in (?:%|prozent|percent))?\\s*\\??$`, "i").exec(t) ??
    new RegExp(`^(?:what (?:percent|percentage|%) (?:is|of) )${NUMBER} (?:of|is) ${NUMBER}\\s*\\??$`, "i").exec(t);
  if (!m) return null;
  const [a, b] = [parseNum(m[1], lang), parseNum(m[2], lang)];
  if (!Number.isFinite(a) || !(b > 0)) return null;
  const f = (n: number) => new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(n);
  return { value: `${f((a / b) * 100)}${lang === "de" ? " " : ""}%`, note: `${near(a, lang)} ${lang === "de" ? "von" : "of"} ${near(b, lang)}`, cat: "calc", tool: "percentage" };
}
/** "100 € netto", "119 brutto": the German rates, the standard one large. */
function money(t: string, lang: Locale): Answer | null {
  if (lang !== "de") return null;
  const m = new RegExp(`^(?:(netto|brutto) )?${NUMBER}\\s?(?:€|euro|eur)?(?: (netto|brutto))?$`, "i").exec(t);
  const kind = (m?.[1] ?? m?.[3])?.toLowerCase();
  if (!m || !kind || (m[1] && m[3])) return null;
  const n = parseNum(m[2], lang);
  if (!Number.isFinite(n)) return null;
  const f = (v: number) => new Intl.NumberFormat(lang, { style: "currency", currency: "EUR" }).format(v).replace(/\u00a0/g, " ");
  const at = (r: number) => (kind === "netto" ? n * (1 + r / 100) : n / (1 + r / 100));
  return { value: f(at(19)), note: `${kind === "netto" ? "brutto" : "netto"} bei 19 % MwSt., bei 7 % sind es ${f(at(7))}`, cat: "calc", tool: "vat" };
}

/* Sums --------------------------------------------------------------------- */
const PHONE = /^(?:\+|00?[1-9])[\d\s/()-]{5,}$/;
function sum(t: string, lang: Locale, now: Date): Answer | null {
  if (!/\d/.test(t) || PHONE.test(t) || /^\d+(?:-\d+){2,}$/.test(t) || /^\d{4}-\d\d(-\d\d)?$/.test(t)) return null;
  // From one time to a later one is a span, not a negative number.
  const span = /^(\d{1,2}):(\d\d)(?: uhr)?\s?(?:-|–|bis|to)\s?(\d{1,2}):(\d\d)(?: uhr)?$/i.exec(t);
  if (span) {
    const [a, b, c, d] = span.slice(1).map(Number);
    if (a > 24 || c > 24 || b > 59 || d > 59) return null;
    const min = (c * 60 + d - a * 60 - b + 1440) % 1440;
    return { value: `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} h`, note: c * 60 + d < a * 60 + b ? `${t}, ${lang === "de" ? "über Mitternacht" : "past midnight"}` : t, cat: "calc", tool: "note-calculator" };
  }
  let s = t
    .replace(/\s*[=?]\s*$/, "")
    .replace(/(\d)\s*[x×]\s*(?=\d)/gi, "$1 × ")
    .replace(/(\d+)\s*(?:h|std\.?|stunden?|hours?)\s+(\d{1,2})\s*(?:min\.?|minuten?|minutes?)(?!\p{L})/giu, (_, h, m) => `${h}:${m.padStart(2, "0")}`)
    .replace(/\b(sqrt|wurzel)\s+(?:aus\s+)?(\d[\d.,]*)/gi, "$1($2)");
  const open = s.split("(").length - s.split(")").length;
  if (open < 0) return null;
  // While someone is still typing, the last brackets are open. They belong at the end.
  s += ")".repeat(open);
  if (!/[+*/×÷·^%−–-]|\d\s*(?:mal|plus|minus|durch|times|k)\b|\b(?:sqrt|wurzel|round|runden)\(|\b(?:von|of|in)\b/i.test(s)) return null;
  // "5 in cm" could mean inches, or nothing at all.
  if (/^[\d.,]+ in \S+$/i.test(s) && !/%|prozent|percent/i.test(s)) return null;
  const line = read(s, lang, now);
  if (line?.kind !== "value" || !line.value || line.name) return null;
  // The notepad may skip words it does not know, a quick answer may not: "2 cups in ml" is not 2 ml.
  const rest = [...s].map((c, i) => (line.tokens.some((x) => i >= x.from && i < x.to) ? " " : c)).join("");
  if (/[^\s=]/.test(rest)) return null;
  // One number alone is no sum.
  if (line.tokens.length < 2) return null;
  const value = formatValue(line.value, lang);
  return value === t ? null : { value, note: t, cat: "calc", tool: "note-calculator" };
}
function read(s: string, lang: Locale, now: Date): Line | null {
  try {
    return evaluate(s, lang, Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY).lines[0] ?? null;
  } catch {
    return null;
  }
}
