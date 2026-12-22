/** Time app logic: zone offsets, wall-clock to instant, meeting overlaps and Unix timestamps. */
export function offset(tz: string, d: Date) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(d);
  const g = (t: string) => +p.find((x) => x.type === t)!.value;
  return (Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"), g("second")) - Math.floor(d.getTime() / 1000) * 1000) / 60000;
}
export const validZone = (tz: unknown): tz is string => {
  if (typeof tz !== "string" || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** "2026-12-22T15:00" as a wall clock in tz → the instant. Handles DST gaps by a second pass. */
export function fromWall(local: string, tz: string) {
  const m = local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let t = guess - offset(tz, new Date(guess)) * 60000;
  t = guess - offset(tz, new Date(t)) * 60000;
  return new Date(t);
}
export function toWall(d: Date, tz: string) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d);
  const g = (t: string) => p.find((x) => x.type === t)!.value;
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`;
}
export const fmtOffset = (exact: number, min = Math.round(exact)) => `UTC${min < 0 ? "−" : "+"}${String(Math.floor(Math.abs(min) / 60)).padStart(2, "0")}:${String(Math.abs(min) % 60).padStart(2, "0")}`;
export const city = (tz: string) => tz.split("/").pop()!.replace(/_/g, " ");

/** For each hour of the day in the first zone, the local hour in every zone and whether everyone is within working hours. */
export function planner(day: string, zones: string[], work: [number, number]) {
  const rows: { at: Date; hours: number[]; ok: boolean[] }[] = [];
  const start = fromWall(`${day}T00:00`, zones[0]);
  if (!start) return [];
  for (let h = 0; h < 24; h++) {
    const at = new Date(start.getTime() + h * 3600000);
    const hours = zones.map((z) => {
      const w = toWall(at, z);
      return +w.slice(11, 13) + +w.slice(14, 16) / 60;
    });
    rows.push({ at, hours, ok: hours.map((x) => x >= work[0] && x + 1 <= work[1]) });
  }
  return rows;
}

/** Read a timestamp in seconds, milliseconds, microseconds or nanoseconds, or a date text. */
export function readStamp(raw: string): { d: Date; unit: "s" | "ms" | "us" | "ns" | "text" } | null {
  const s = raw.trim();
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s), digits = s.replace(/^-/, "").split(".")[0].length;
    const [unit, ms] = digits <= 11 ? (["s", n * 1000] as const) : digits <= 14 ? (["ms", n] as const) : digits <= 17 ? (["us", n / 1000] as const) : (["ns", n / 1e6] as const);
    const d = new Date(ms);
    return isNaN(+d) ? null : { d, unit };
  }
  // "11.12.2026 15:30" is 11 December; browsers would read it as 12 November.
  const de = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[\s,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?(?:\s*Uhr)?$/.exec(s);
  if (de) {
    const [dd, mm, yy, h = 0, mi = 0, sec = 0] = de.slice(1).map((x) => (x === undefined ? undefined : +x)) as number[];
    const d = new Date(yy, mm - 1, dd, h, mi, sec);
    return d.getDate() === dd && d.getMonth() === mm - 1 && h < 24 && mi < 60 && sec < 60 ? { d, unit: "text" } : null;
  }
  const t = Date.parse(s);
  return isNaN(t) ? null : { d: new Date(t), unit: "text" };
}
