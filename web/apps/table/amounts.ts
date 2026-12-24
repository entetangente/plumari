/**
 * Numbers for Excel, cell by cell: "1.234,56 €", "-12 %", "84,20-". A wrong number is worse than a
 * text, so whatever can be read in two ways stays text.
 */
import { parseNum } from "@/lib/number";

/** `format`: Excel number format that keeps the sign the cell had. */
export type Amount = { n: number; format?: string };

const CUR = "€|EUR|Euro|CHF|Fr\\.|US\\$|\\$|USD|£|GBP";
const CELL = new RegExp(`^([+−–-]?|[−-]\\s)(?:(${CUR})\\s?)?([+−–-]?)(\\d[\\d.,'’\\s]*?)(?:\\s?(${CUR}|%))?\\s?([−-]?)$`, "i");
/** Groups are separated the same way and have three digits, so "12 50" and "1.2.3" are no numbers. */
const NUMBER = /^(?:\d+|\d{1,3}(?:([.,'’\s])\d{3})(?:\1\d{3})*)(?:[.,]\d+)?$/;
/** "1.234": thousands or decimals? */
const OPEN = /^[1-9]\d{0,2}[.,]\d{3}$/;

type Read = { num: string; neg: boolean; cur?: string; front: boolean; percent: boolean };
function read(raw: string): Read | null {
  const m = CELL.exec(raw.trim());
  if (!m) return null;
  const [, s1, before, s2, num, after, s3] = m;
  const signs = [s1.trim(), s2, s3].filter(Boolean);
  const percent = after === "%";
  if (signs.length > 1 || (before && after) || !NUMBER.test(num) || /^0\d/.test(num) || num.replace(/\D/g, "").length > 15) return null;
  // Behind a number the sign is only clear after an amount: "84,20-", but not "4711-" or "19 %-".
  if (s3 && (percent || !(/[.,]\d\d$/.test(num) || after))) return null;
  // "- 5" may be a dash; with a currency it is a minus.
  if (/\s/.test(s1) && !(before || after) ) return null;
  return { num, neg: !!signs[0] && signs[0] !== "+", cur: before ?? (percent ? undefined : after), front: !!before, percent };
}

/** The decimal sign if the number itself shows which one it is. */
function decimal(num: string): "," | "." | null {
  const seps = num.replace(/[^.,]/g, "");
  if (!seps || OPEN.test(num)) return null;
  const last = seps[seps.length - 1] as "," | ".";
  return seps.length > 1 && new Set(seps).size === 1 ? (last === "," ? "." : ",") : last;
}

/** For each cell of a column its number, or null where it has to stay text. */
export function amounts(values: string[], lang: string): (Amount | null)[] {
  const cells = values.map(read);
  const clear = new Set(cells.map((c) => c && decimal(c.num)).filter(Boolean));
  const own = lang === "de" ? "," : ".";
  const how = clear.size === 1 ? [...clear][0]! : null;
  return cells.map((c) => {
    if (!c) return null;
    let dec: "," | "." = decimal(c.num) ?? how ?? own;
    const plain = !c.cur && !c.percent;
    // "24.12" between words in a German table is rather a day than a number.
    if (plain && /[.,]/.test(c.num) && dec !== own) return null;
    if (OPEN.test(c.num) && !how) {
      const group = c.num.includes(own === "," ? "." : ",");
      // Amounts rarely have three decimals and percentages rarely thousands.
      if (plain || (c.cur ? !group : group)) return null;
      dec = own;
    }
    const n = parseNum(c.num, dec === "," ? "de" : "en");
    if (!Number.isFinite(n)) return null;
    const at = c.num.lastIndexOf(dec);
    const places = at < 0 ? 0 : c.num.length - at - 1;
    const value = c.neg && n ? -n : n;
    const digits = places ? `.${"0".repeat(places)}` : "";
    if (c.percent) return { n: Number((value / 100).toPrecision(15)), format: `0${digits}%` };
    if (!c.cur) return { n: value };
    return { n: value, format: c.front ? `"${c.cur} "#,##0${digits}` : `#,##0${digits}" ${c.cur}"` };
  });
}
