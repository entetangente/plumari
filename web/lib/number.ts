/**
 * Read a number the way a person of that language writes it. "1.234" is 1234 in German and 1.234 in
 * English, "0,125" is an eighth in German. Currency signs, percent signs, spaces and Swiss
 * apostrophes are ignored. Anything that is not clearly a number gives NaN, never a wrong value.
 */
export function parseNum(input: string, lang: string = "en"): number {
  const t = input
    .replace(/[\s\u00a0\u202f'’_]/g, "")
    .replace(/[−–]/g, "-")
    .replace(/^([+-]?)(?:€|\$|£|%|EUR|CHF|USD|GBP|Fr\.)/i, "$1")
    .replace(/(?:€|\$|£|%|EUR|CHF|USD|GBP|Fr\.)$/i, "");
  if (!t) return NaN;
  const dots = t.split(".").length - 1;
  const commas = t.split(",").length - 1;
  let dec = "";
  if (dots && commas) dec = t.lastIndexOf(".") > t.lastIndexOf(",") ? "." : ",";
  else if (dots + commas === 1) {
    const sep = dots ? "." : ",";
    const grouped = /^[+-]?[1-9]\d{0,2}[.,]\d{3}$/.test(t);
    // Only "1.234" and "1,234" are ambiguous; there the language decides.
    dec = grouped && sep === (lang === "de" ? "." : ",") ? "" : sep;
  }
  const m = /^([+-]?)([\d.,]*?)(e[+-]?\d+)?$/i.exec(t);
  if (!m) return NaN;
  const cut = dec ? m[2].lastIndexOf(dec) : -1;
  const whole = cut < 0 ? m[2] : m[2].slice(0, cut);
  const frac = cut < 0 ? "" : m[2].slice(cut + 1);
  if (!/^\d*$/.test(frac) || (!whole && !frac)) return NaN;
  // Group separators must really form groups of three: "1.2.3" is a typo, not 123.
  if (!/^\d*$/.test(whole) && !/^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/.test(whole)) return NaN;
  return Number(`${m[1]}${whole.replace(/[.,]/g, "") || "0"}${frac ? `.${frac}` : ""}${m[3] ?? ""}`);
}

/** The same number in a form that reads equally in every language, used in links. */
export function neutralNum(input: string, lang: string) {
  const n = parseNum(input, lang);
  if (!Number.isFinite(n)) return input;
  const s = String(n);
  return /\.\d{3}$/.test(s) ? `${s}0` : s;
}

/** Round to cents, half away from zero, without binary artefacts (1.005 → 1.01). */
export function cents(v: number) {
  if (!Number.isFinite(v)) return NaN;
  return (Math.sign(v) * Math.round(Number((Math.abs(v) * 100).toPrecision(15)))) / 100 || 0;
}
