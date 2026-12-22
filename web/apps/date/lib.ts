/** Date app logic. Dates are plain calendar days (UTC midnight), so time zones and DST never shift a result. */
export type State = "none" | "BW" | "BY" | "BE" | "BB" | "HB" | "HH" | "HE" | "MV" | "NI" | "NW" | "RP" | "SL" | "SN" | "ST" | "SH" | "TH" | "AT" | "CH";
export const STATES: State[] = ["none", "BW", "BY", "BE", "BB", "HB", "HH", "HE", "MV", "NI", "NW", "RP", "SL", "SN", "ST", "SH", "TH", "AT", "CH"];
const DAY = 86400000;
export const day = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d);
/** 31 February is not a date; some browsers would quietly read it as 3 March. */
export const parseIso = (s: string) => {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + "T00:00:00Z") : NaN;
  return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === s ? t : NaN;
};
/** "2026-12-24", "24.12.2026" or the date part of "2026-12-24T18:00Z" as an ISO date, or null. */
export function readDate(raw: string) {
  const s = raw.trim();
  const de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})\b/.exec(s);
  const v = de ? `${de[3]}-${de[2].padStart(2, "0")}-${de[1].padStart(2, "0")}` : /^\d{4}-\d{2}-\d{2}/.exec(s)?.[0];
  return v && !isNaN(parseIso(v)) ? v : null;
}
export const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const todayIso = () => {
  const d = new Date();
  return iso(day(d.getFullYear(), d.getMonth() + 1, d.getDate()));
};

/** Easter Sunday (Gregorian, anonymous algorithm). */
export function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), dd = ((h + l - 7 * m + 114) % 31) + 1;
  return day(y, month, dd);
}

export type Holiday = { t: number; key: string };
const has = (s: State, list: string) => list.split(" ").includes(s);
/** Public holidays for Germany by state, plus Austria and Switzerland (federal days only). */
export function holidays(y: number, s: State): Holiday[] {
  if (s === "none") return [];
  const E = easter(y), out: Holiday[] = [];
  const add = (t: number, key: string) => out.push({ t, key });
  if (s === "AT") {
    [[1, 1, "newYear"], [1, 6, "epiphany"], [5, 1, "labour"], [8, 15, "assumption"], [10, 26, "nationalAT"], [11, 1, "allSaints"], [12, 8, "immaculate"], [12, 25, "xmas1"], [12, 26, "stephen"]].forEach(([m, d, k]) => add(day(y, +m, +d), String(k)));
    add(E + DAY, "easterMon"); add(E + 39 * DAY, "ascension"); add(E + 50 * DAY, "whitMon"); add(E + 60 * DAY, "corpus");
  } else if (s === "CH") {
    add(day(y, 1, 1), "newYear"); add(E - 2 * DAY, "goodFri"); add(E + DAY, "easterMon"); add(E + 39 * DAY, "ascension"); add(E + 50 * DAY, "whitMon"); add(day(y, 8, 1), "nationalCH"); add(day(y, 12, 25), "xmas1"); add(day(y, 12, 26), "stephen");
  } else {
    add(day(y, 1, 1), "newYear");
    if (has(s, "BW BY ST")) add(day(y, 1, 6), "epiphany");
    if (has(s, "BE") && y >= 2019 || has(s, "MV") && y >= 2023) add(day(y, 3, 8), "women");
    add(E - 2 * DAY, "goodFri");
    if (has(s, "BB")) add(E, "easterSun");
    add(E + DAY, "easterMon");
    add(day(y, 5, 1), "labour");
    add(E + 39 * DAY, "ascension");
    if (has(s, "BB")) add(E + 49 * DAY, "whitSun");
    add(E + 50 * DAY, "whitMon");
    if (has(s, "BW BY HE NW RP SL")) add(E + 60 * DAY, "corpus");
    if (has(s, "SL")) add(day(y, 8, 15), "assumption");
    if (has(s, "TH") && y >= 2019) add(day(y, 9, 20), "children");
    // Berlin made these single days: 75 and 80 years after the end of the war, 75 years after the uprising of 1953.
    if (has(s, "BE")) for (const [yy, m, d, k] of [[2020, 5, 8, "liberation"], [2025, 5, 8, "liberation"], [2028, 6, 17, "uprising"]] as const) if (y === yy) add(day(y, m, d), k);
    if (y >= 1990) add(day(y, 10, 3), "unity");
    if (has(s, "BB MV SN ST TH") || (has(s, "HB HH NI SH") && y >= 2018) || y === 2017) add(day(y, 10, 31), "reformation");
    if (has(s, "BW BY NW RP SL")) add(day(y, 11, 1), "allSaints");
    if (has(s, "SN") || (y >= 1990 && y < 1995)) {
      // Wednesday before 23 November.
      const n23 = day(y, 11, 23), wd = new Date(n23).getUTCDay();
      add(n23 - ((wd + 4) % 7 || 7) * DAY, "repentance");
    }
    add(day(y, 12, 25), "xmas1");
    add(day(y, 12, 26), "xmas2");
  }
  return out.sort((a, b) => a.t - b.t);
}

const holidaySet = (from: number, to: number, s: State) => {
  const set = new Map<number, string>();
  for (let y = new Date(from).getUTCFullYear(); y <= new Date(to).getUTCFullYear(); y++) for (const h of holidays(y, s)) set.set(h.t, h.key);
  return set;
};
export type Week = boolean[]; // index 0 = Sunday … 6 = Saturday, true = working day
export const MON_FRI: Week = [false, true, true, true, true, true, false];

/** Working days in [from, to), or (from, to] … always counting from the earlier date. */
export function workdays(a: number, b: number, s: State, week: Week = MON_FRI, inclEnd = false) {
  const from = Math.min(a, b), to = Math.max(a, b) + (inclEnd ? DAY : 0);
  const hol = holidaySet(from, to, s);
  let n = 0, off = 0;
  for (let t = from; t < to; t += DAY) {
    if (!week[new Date(t).getUTCDay()]) continue;
    if (hol.has(t)) off++;
    else n++;
  }
  return { n, off };
}
export function addWorkdays(start: number, n: number, s: State, week: Week = MON_FRI) {
  if (!week.some(Boolean)) return start;
  const step = n < 0 ? -DAY : DAY;
  let left = Math.abs(n), t = start;
  const hol = holidaySet(start - 3 * 366 * DAY - Math.abs(n) * 2 * DAY, start + 3 * 366 * DAY + Math.abs(n) * 2 * DAY, s);
  while (left > 0) {
    t += step;
    if (week[new Date(t).getUTCDay()] && !hol.has(t)) left--;
  }
  return t;
}

/** Calendar difference in years, months and days, like counting on a calendar. */
export function ymd(a: number, b: number) {
  const [x, y] = a <= b ? [a, b] : [b, a];
  const dx = new Date(x), dy = new Date(y);
  let total = (dy.getUTCFullYear() - dx.getUTCFullYear()) * 12 + dy.getUTCMonth() - dx.getUTCMonth();
  if (addMonths(x, total) > y) total--;
  return { years: Math.floor(total / 12), months: total % 12, days: Math.round((y - addMonths(x, total)) / DAY) };
}
export const addMonths = (t: number, n: number) => {
  const d = new Date(t), target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(d.getUTCDate(), last));
};

/** ISO 8601 week number (weeks start Monday, week 1 contains the first Thursday). */
export function isoWeek(t: number) {
  const d = new Date(t), wd = (d.getUTCDay() + 6) % 7;
  const thu = t - wd * DAY + 3 * DAY, y = new Date(thu).getUTCFullYear();
  return { week: Math.floor((thu - day(y, 1, 1)) / (7 * DAY)) + 1, year: y };
}
export const dayOfYear = (t: number) => Math.floor((t - day(new Date(t).getUTCFullYear(), 1, 1)) / DAY) + 1;
export const daysIn = (y: number) => (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0) ? 366 : 365);
export { DAY };
