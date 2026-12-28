/**
 * "5 km", "350 °F", "2,5 cups", "6 l/100 km": a number with a unit, as people paste it.
 * Kept apart from lib.ts so that content recognition on every page stays small.
 */
export type Parsed = { q: string; from: string; to: string; value: string };

/** What people write -> [quantity, unit id]. Lower case, without spaces. */
const ALIAS: Record<string, [string, string]> = {};
const add = (q: string, id: string, ...names: string[]) => names.forEach((n) => (ALIAS[n] = [q, id]));
add("length", "mm", "mm", "millimeter", "millimetre", "millimetres", "millimeters");
add("length", "cm", "cm", "zentimeter", "centimeter", "centimetre", "centimetres", "centimeters");
add("length", "m", "m", "meter", "metre", "metres", "meters");
add("length", "km", "km", "kilometer", "kilometre", "kilometres", "kilometers");
add("length", "in", "in", "inch", "inches", "zoll", '"', "″");
add("length", "ft", "ft", "foot", "feet", "fuß", "fuss", "'", "′");
add("length", "yd", "yd", "yard", "yards");
add("length", "mi", "mi", "mile", "miles", "meile", "meilen");
add("length", "nmi", "nmi", "seemeile", "seemeilen", "nauticalmile", "nauticalmiles");
add("mass", "mg", "mg", "milligramm", "milligram", "milligrams");
add("mass", "g", "g", "gramm", "gram", "grams", "gr");
add("mass", "kg", "kg", "kilo", "kilogramm", "kilogram", "kilograms", "kilos");
add("mass", "oz", "oz", "ounce", "ounces", "unze", "unzen");
add("mass", "lb", "lb", "lbs", "pound", "pounds");
add("mass", "st", "stone", "stones");
add("temp", "C", "°c", "°", "grad", "gradcelsius", "celsius", "c");
add("temp", "F", "°f", "fahrenheit", "f");
add("temp", "K", "kelvin");
add("volume", "ml", "ml", "milliliter", "millilitre", "millilitres", "milliliters");
add("volume", "cl", "cl", "zentiliter", "centilitre");
add("volume", "l", "l", "liter", "litre", "litres", "liters", "ltr");
add("volume", "m3", "m3", "m³", "kubikmeter", "cbm");
add("volume", "tsp", "tsp", "tl", "teelöffel", "teaspoon", "teaspoons");
add("volume", "tbsp", "tbsp", "el", "esslöffel", "tablespoon", "tablespoons");
add("volume", "cup", "cup", "cups", "tasse", "tassen");
add("volume", "floz", "floz", "fl.oz", "fl.oz.");
add("volume", "gal", "gal", "gallon", "gallons", "gallone", "gallonen");
add("area", "cm2", "cm2", "cm²");
add("area", "m2", "m2", "m²", "qm", "quadratmeter", "sqm");
add("area", "ha", "ha", "hektar", "hectare", "hectares");
add("area", "km2", "km2", "km²");
add("area", "ft2", "ft2", "ft²", "sqft", "squarefeet");
add("area", "ac", "ac", "acre", "acres");
add("speed", "ms", "m/s");
add("speed", "kmh", "km/h", "kmh", "kph");
add("speed", "mph", "mph");
add("speed", "kn", "kn", "kt", "knoten", "knots");
add("time", "min", "min", "minute", "minuten", "minutes");
add("time", "h", "h", "std", "stunde", "stunden", "hour", "hours");
add("time", "d", "tag", "tage", "day", "days");
add("time", "wk", "woche", "wochen", "week", "weeks");
add("data", "KB", "kb");
add("data", "MB", "mb");
add("data", "GB", "gb");
add("data", "TB", "tb");
add("data", "KiB", "kib");
add("data", "MiB", "mib");
add("data", "GiB", "gib");
add("data", "TiB", "tib");
add("energy", "kJ", "kj");
add("energy", "kcal", "kcal");
add("energy", "kWh", "kwh");
add("energy", "BTU", "btu");
add("power", "W", "w", "watt");
add("power", "kW", "kw", "kilowatt");
add("power", "PS", "ps");
add("power", "hp", "hp", "bhp");
add("pressure", "hPa", "hpa");
add("pressure", "mbar", "mbar", "millibar");
add("pressure", "MPa", "mpa", "megapascal");
add("pressure", "Torr", "torr");
add("pressure", "bar", "bar");
add("pressure", "psi", "psi");
add("pressure", "atm", "atm");
add("pressure", "mmHg", "mmhg");
add("fuel", "l100", "l/100km", "l/100");
add("fuel", "mpg", "mpg");
add("fuel", "kml", "km/l");
add("type", "px", "px");
add("type", "rem", "rem");
add("type", "pt", "pt");

/** The unit people usually want next to the one they have. */
const PAIR: Record<string, string> = {
  mm: "in", cm: "in", m: "ft", km: "mi", in: "cm", ft: "m", yd: "m", mi: "km", nmi: "km",
  mg: "g", g: "oz", kg: "lb", oz: "g", lb: "kg", st: "kg",
  C: "F", F: "C", K: "C",
  ml: "floz", cl: "ml", l: "gal", m3: "l", tsp: "ml", tbsp: "ml", cup: "ml", floz: "ml", gal: "l",
  cm2: "m2", m2: "ft2", ha: "ac", km2: "ha", ft2: "m2", ac: "ha",
  ms: "kmh", kmh: "mph", mph: "kmh", kn: "kmh",
  min: "h", h: "min", d: "h", wk: "d",
  KB: "KiB", MB: "MiB", GB: "GiB", TB: "TiB", KiB: "KB", MiB: "MB", GiB: "GB", TiB: "TB",
  kJ: "kcal", kcal: "kJ", kWh: "kcal", BTU: "kWh",
  W: "PS", kW: "PS", PS: "kW", hp: "kW",
  hPa: "mmHg", bar: "psi", psi: "bar", atm: "bar", mmHg: "hPa", mbar: "hPa", MPa: "bar", Torr: "hPa",
  l100: "mpg", mpg: "l100", kml: "l100",
  px: "rem", rem: "px", pt: "px",
};

const RE = /^(-?\d{1,3}(?:[.\s]\d{3})*(?:,\d+)?|-?\d+(?:[.,]\d+)?)\s*([^\d\s].{0,15})$/;

/** A single number with a unit, or null. Single letters only count where nothing else is meant (°C, h). */
export function parseQuantity(raw: string): Parsed | null {
  const t = raw.trim();
  if (t.length > 32 || t.includes("\n")) return null;
  const m = RE.exec(t);
  if (!m) return null;
  const unit = m[2].toLowerCase().replace(/\s+/g, "").replace(/\.$/, "");
  const hit = ALIAS[unit];
  if (!hit) return null;
  const [q, from] = hit;
  // "5 c" or "3 f" alone are rarely temperatures; "5 °" with nothing else is.
  if ((unit === "c" || unit === "f") && !/°/.test(m[2])) return null;
  let value = m[1].replace(/\s/g, "");
  // "1.500,5" (German) -> "1500,5"; "1,5" stays for parseNum.
  if (/\.\d{3}(?:,|$)/.test(value) && value.includes(",")) value = value.replace(/\./g, "");
  return { q, from, to: PAIR[from] ?? from, value };
}

/** Only read next to a second unit ("80 kg in Pfund"), alone they would catch too much. */
const EXTRA: Record<string, [string, string]> = {
  pfund: ["mass", "pfd"], t: ["mass", "t"], tonne: ["mass", "t"], tonnen: ["mass", "t"], tonnes: ["mass", "t"],
  k: ["temp", "K"], ms: ["time", "ms"], s: ["time", "s"], sek: ["time", "s"], sekunde: ["time", "s"], sekunden: ["time", "s"], second: ["time", "s"], seconds: ["time", "s"],
  d: ["time", "d"], tagen: ["time", "d"], monat: ["time", "mo"], monate: ["time", "mo"], monaten: ["time", "mo"], month: ["time", "mo"], months: ["time", "mo"],
  jahr: ["time", "yr"], jahre: ["time", "yr"], jahren: ["time", "yr"], year: ["time", "yr"], years: ["time", "yr"],
  metern: ["length", "m"], kilometern: ["length", "km"], zentimetern: ["length", "cm"], litern: ["volume", "l"], ar: ["area", "a"],
  wh: ["energy", "Wh"], j: ["energy", "J"], joule: ["energy", "J"], kalorien: ["energy", "kcal"], kilojoule: ["energy", "kJ"], pa: ["pressure", "Pa"], pascal: ["pressure", "Pa"], kpa: ["pressure", "kPa"],
};
const known = (w: string) => {
  const t = w.toLowerCase().replace(/[\s()]+/g, "").replace(/\.$/, "");
  return Object.hasOwn(ALIAS, t) ? ALIAS[t] : Object.hasOwn(EXTRA, t) ? EXTRA[t] : null;
};
const BOTH = /^(-?\d[\d.,\s]*?)\s*([^\d\s][^\d]{0,15}?|l\/100\s?km|m2|m3|cm2|km2|ft2)\s+(?:in|nach|to|zu|as|als)\s+(\S.{0,20})$/i;

/** "5 km in Meilen", "350 F to C": number, unit and wanted unit. The value stays as written. */
export function parseConversion(raw: string): Parsed | null {
  const m = BOTH.exec(raw.trim().replace(/\s*(?:→|->|=)\s*/, " in ").replace(/[−–]/g, "-").replace(/\s*\?$/, ""));
  const a = m && known(m[2]);
  const b = m && known(m[3]);
  // Feet or a stone of time: the same quantity on both sides, or it is not a conversion.
  return a && b && a[0] === b[0] && a[1] !== b[1] ? { q: a[0], from: a[1], to: b[1], value: m![1].replace(/\s/g, "") } : null;
}
