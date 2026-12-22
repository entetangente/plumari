/**
 * Units for the note calculator. Every unit has a factor to its base and a dimension vector,
 * so "8 h × 45 €/h" cancels to € and "120 km ÷ 1,5 h" becomes km/h without special cases.
 */
export type Dims = Record<string, number>;
export type Unit = { id: string; show: string; f: number; dims: Dims; offset?: number; currency?: boolean };

const U: Unit[] = [];
const NAMES = new Map<string, Unit>();
const EXACT = new Map<string, Unit>();

function def(id: string, f: number, dims: Dims, names: string, extra: Partial<Unit> = {}) {
  const u: Unit = { id, show: id, f, dims, ...extra };
  U.push(u);
  EXACT.set(id, u);
  // Names are case-insensitive, symbols (id and everything after "|") are exact.
  const [words, symbols = ""] = names.split("|");
  words.split(" ").filter(Boolean).forEach((n) => NAMES.set(n, u));
  symbols.split(" ").filter(Boolean).forEach((n) => EXACT.set(n, u));
  return u;
}

const L = (p = 1): Dims => ({ length: p });
def("mm", 0.001, L(), "millimeter millimetre millimeters millimetres");
def("cm", 0.01, L(), "zentimeter centimeter centimetre centimeters centimetres");
def("dm", 0.1, L(), "dezimeter");
def("m", 1, L(), "meter metre meters metres metern");
def("km", 1000, L(), "kilometer kilometre kilometers kilometres kilometern");
def("in", 0.0254, L(), "inch inches zoll");
def("ft", 0.3048, L(), "foot feet fuß");
def("yd", 0.9144, L(), "yard yards");
def("mi", 1609.344, L(), "mile miles meile meilen");
def("m²", 1, L(2), "qm quadratmeter sqm|m2");
def("cm²", 1e-4, L(2), "|cm2");
def("km²", 1e6, L(2), "|km2");
def("ha", 1e4, L(2), "hektar hectare hectares");
def("ft²", 0.09290304, L(2), "sqft|ft2");
def("ml", 1e-6, L(3), "milliliter millilitre");
def("cl", 1e-5, L(3), "zentiliter centilitre");
def("l", 1e-3, L(3), "liter litre liters litres litern|L");
def("m³", 1, L(3), "kubikmeter|m3");
def("gal", 0.003785411784, L(3), "gallon gallons gallone gallonen");
const M: Dims = { mass: 1 };
def("mg", 1e-6, M, "milligramm milligram");
def("g", 1e-3, M, "gramm gram grams");
def("kg", 1, M, "kilo kilos kilogramm kilogram kilograms");
def("t", 1000, M, "tonne tonnen tonnes");
def("oz", 0.028349523125, M, "unze unzen ounce ounces");
def("lb", 0.45359237, M, "lbs pound pounds");
const T: Dims = { time: 1 };
def("ms", 0.001, T, "millisekunden milliseconds");
def("s", 1, T, "sek sec sekunde sekunden second seconds");
def("min", 60, T, "minute minuten minutes");
def("h", 3600, T, "std stunde stunden hour hours hr hrs");
/** Same as h, written as 8:45. Comes from time literals. */
export const HM = def("h:mm", 3600, T, "hh:mm");
export const DAY = def("d", 86400, T, "tag tage tagen day days");
export const WEEK = def("wk", 604800, T, "woche wochen week weeks");
export const MONTH = def("mo", 86400 * 30.4375, T, "monat monate monaten month months mon");
export const YEAR = def("yr", 86400 * 365.25, T, "jahr jahre jahren year years");
def("mph", 0.44704, { length: 1, time: -1 }, "");
def("kn", 0.514444, { length: 1, time: -1 }, "knoten knots");
const B: Dims = { data: 1 };
def("B", 1, B, "byte bytes");
(["KB", "MB", "GB", "TB"] as const).forEach((x, i) => def(x, 1000 ** (i + 1), B, x === "KB" ? "|kB" : ""));
(["KiB", "MiB", "GiB", "TiB"] as const).forEach((x, i) => def(x, 1024 ** (i + 1), B, ""));
(["kbit", "Mbit", "Gbit"] as const).forEach((x, i) => def(x, 1000 ** (i + 1) / 8, B, ""));
const E: Dims = { mass: 1, length: 2, time: -2 };
def("J", 1, E, "joule");
def("kJ", 1000, E, "kilojoule");
def("kcal", 4184, E, "kalorien kilokalorien calories");
def("Wh", 3600, E, "");
export const KWH = def("kWh", 3.6e6, E, "kwh");
const P: Dims = { mass: 1, length: 2, time: -3 };
def("W", 1, P, "watt");
def("kW", 1000, P, "kilowatt");
def("PS", 735.49875, P, "");
def("°C", 1, { temp: 1 }, "celsius", { offset: 273.15 });
def("°F", 5 / 9, { temp: 1 }, "fahrenheit", { offset: 459.67 * (5 / 9) });
def("K", 1, { temp: 1 }, "kelvin", { offset: 0 });
const cur = (id: string, names: string) => def(id, 1, { [`cur:${id}`]: 1 }, names, { currency: true });
export const EUR = cur("€", "eur euro euros|€");
cur("$", "usd dollar dollars|$");
cur("£", "gbp|£");
cur("CHF", "chf franken|Fr");
cur("¥", "jpy yen|¥");
cur("zł", "pln zloty złoty");
cur("kr", "sek nok dkk kronen");
NAMES.set("sek", EXACT.get("s")!);
NAMES.set("cent", def("ct", 0.01, EUR.dims, "cents", { currency: true }));

/** "sek" etc. are words; a bare symbol like "m" or "MB" must match exactly. */
export function findUnit(w: string): Unit | undefined {
  return EXACT.get(w) ?? NAMES.get(w.toLowerCase());
}
