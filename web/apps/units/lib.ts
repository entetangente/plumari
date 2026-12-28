/** Units app logic: quantities with factors to a base unit, and a recipe scaler that also turns cups into grams. */
type L = { en: string; de: string };
export type Unit = { id: string; name: L; f: number; sym?: string };
export type Quantity = { id: string; name: L; units: Unit[]; base: string; to?: (v: number, u: string) => number; from?: (v: number, u: string) => number };
const u = (id: string, en: string, de: string, f: number): Unit => ({ id, name: { en, de }, f });

/** Kilometres per litre in one mile per gallon. */
const US_MPG = 1.609344 / 3.785411784, UK_MPG = 1.609344 / 4.54609;

export const QS: Quantity[] = [
  { id: "length", name: { en: "Length", de: "Länge" }, base: "m", units: [u("mm", "millimetre", "Millimeter", 1e-3), u("cm", "centimetre", "Zentimeter", 1e-2), u("m", "metre", "Meter", 1), u("km", "kilometre", "Kilometer", 1e3), u("in", "inch", "Zoll", 0.0254), u("ft", "foot", "Fuß", 0.3048), u("yd", "yard", "Yard", 0.9144), u("mi", "mile", "Meile", 1609.344), u("nmi", "nautical mile", "Seemeile", 1852), u("um", "micrometre", "Mikrometer", 1e-6), u("nm", "nanometre", "Nanometer", 1e-9), u("ang", "ångström", "Ångström", 1e-10), u("ly", "light year", "Lichtjahr", 9.4607304725808e15)] },
  { id: "mass", name: { en: "Weight", de: "Gewicht" }, base: "kg", units: [u("mg", "milligram", "Milligramm", 1e-6), u("g", "gram", "Gramm", 1e-3), u("kg", "kilogram", "Kilogramm", 1), u("t", "tonne", "Tonne", 1e3), u("oz", "ounce", "Unze", 0.028349523125), u("lb", "pound", "Pfund (lb)", 0.45359237), u("st", "stone", "Stone", 6.35029318), u("pfd", "German pound", "Pfund (500 g)", 0.5), u("ug", "microgram", "Mikrogramm", 1e-9), u("u", "atomic mass unit (u)", "Atomare Masseneinheit (u)", 1.66053906892e-27)] },
  { id: "temp", name: { en: "Temperature", de: "Temperatur" }, base: "K", units: [u("C", "°C", "°C", 1), u("F", "°F", "°F", 1), u("K", "kelvin", "Kelvin", 1)],
    to: (v, id) => (id === "C" ? v + 273.15 : id === "F" ? ((v - 32) * 5) / 9 + 273.15 : v), from: (v, id) => (id === "C" ? v - 273.15 : id === "F" ? ((v - 273.15) * 9) / 5 + 32 : v) },
  { id: "volume", name: { en: "Volume", de: "Volumen" }, base: "l", units: [u("ml", "millilitre", "Milliliter", 1e-3), u("cl", "centilitre", "Zentiliter", 1e-2), u("l", "litre", "Liter", 1), u("m3", "cubic metre", "Kubikmeter", 1e3), u("tsp", "teaspoon", "Teelöffel", 0.005), u("tbsp", "tablespoon", "Esslöffel", 0.015), u("cup", "cup (US)", "Tasse (US)", 0.2365882365), u("floz", "fluid ounce (US)", "Flüssigunze (US)", 0.0295735295625), u("gal", "gallon (US)", "Gallone (US)", 3.785411784), u("ukgal", "gallon (UK)", "Gallone (UK)", 4.54609), u("ul", "microlitre", "Mikroliter", 1e-6)] },
  { id: "area", name: { en: "Area", de: "Fläche" }, base: "m2", units: [u("cm2", "cm²", "cm²", 1e-4), u("m2", "m²", "m²", 1), u("a", "are", "Ar", 100), u("ha", "hectare", "Hektar", 1e4), u("km2", "km²", "km²", 1e6), u("ft2", "sq ft", "Quadratfuß", 0.09290304), u("ac", "acre", "Acre", 4046.8564224), u("field", "football pitch", "Fußballfeld", 7140)] },
  { id: "speed", name: { en: "Speed", de: "Geschwindigkeit" }, base: "ms", units: [u("ms", "m/s", "m/s", 1), u("kmh", "km/h", "km/h", 1 / 3.6), u("mph", "mph", "mph", 0.44704), u("kn", "knot", "Knoten", 1852 / 3600), u("mach", "Mach (sea level)", "Mach (Meereshöhe)", 340.29)] },
  { id: "time", name: { en: "Time", de: "Zeit" }, base: "s", units: [u("ms", "millisecond", "Millisekunde", 1e-3), u("s", "second", "Sekunde", 1), u("min", "minute", "Minute", 60), u("h", "hour", "Stunde", 3600), u("d", "day", "Tag", 86400), u("wk", "week", "Woche", 604800), u("mo", "month (avg.)", "Monat (Schnitt)", 2629800), u("yr", "year", "Jahr", 31557600)] },
  { id: "data", name: { en: "Data", de: "Daten" }, base: "B", units: [u("bit", "bit", "Bit", 0.125), u("B", "byte", "Byte", 1), u("KB", "kilobyte", "Kilobyte", 1e3), u("MB", "megabyte", "Megabyte", 1e6), u("GB", "gigabyte", "Gigabyte", 1e9), u("TB", "terabyte", "Terabyte", 1e12), u("KiB", "kibibyte", "Kibibyte", 1024), u("MiB", "mebibyte", "Mebibyte", 1048576), u("GiB", "gibibyte", "Gibibyte", 1073741824), u("TiB", "tebibyte", "Tebibyte", 1099511627776)] },
  { id: "energy", name: { en: "Energy", de: "Energie" }, base: "J", units: [u("J", "joule", "Joule", 1), u("kJ", "kilojoule", "Kilojoule", 1e3), u("cal", "calorie", "Kalorie", 4.184), u("kcal", "kilocalorie", "Kilokalorie", 4184), u("Wh", "watt hour", "Wattstunde", 3600), u("kWh", "kilowatt hour", "Kilowattstunde", 3.6e6), u("BTU", "BTU", "BTU", 1055.05585), u("MJ", "megajoule", "Megajoule", 1e6), u("eV", "electronvolt", "Elektronenvolt", 1.602176634e-19)] },
  { id: "power", name: { en: "Power", de: "Leistung" }, base: "W", units: [u("W", "watt", "Watt", 1), u("kW", "kilowatt", "Kilowatt", 1e3), u("PS", "metric horsepower", "PS", 735.49875), u("hp", "horsepower (US)", "hp (US)", 745.699872)] },
  { id: "pressure", name: { en: "Pressure", de: "Druck" }, base: "Pa", units: [u("Pa", "pascal", "Pascal", 1), u("hPa", "hectopascal", "Hektopascal", 100), u("kPa", "kilopascal", "Kilopascal", 1e3), u("bar", "bar", "Bar", 1e5), u("psi", "psi", "psi", 6894.757293168), u("atm", "atmosphere", "Atmosphäre", 101325), u("mmHg", "mmHg", "mmHg", 133.322387415), u("mbar", "millibar", "Millibar", 100), u("MPa", "megapascal", "Megapascal", 1e6), u("Torr", "torr", "Torr", 101325 / 760)] },
  { id: "force", name: { en: "Force", de: "Kraft" }, base: "N", units: [u("mN", "millinewton", "Millinewton", 1e-3), u("kN", "kilonewton", "Kilonewton", 1e3), u("N", "newton", "Newton", 1), u("kp", "kilopond", "Kilopond", 9.80665), u("lbf", "pound-force", "Pfund-Kraft (lbf)", 4.4482216152605), u("dyn", "dyne", "Dyn", 1e-5)] },
  { id: "density", name: { en: "Density", de: "Dichte" }, base: "kgm3", units: [u("kgm3", "kg/m³", "kg/m³", 1), u("kgl", "kg/l", "kg/l", 1e3), u("gcm3", "g/cm³", "g/cm³", 1e3), u("gl", "g/l", "g/l", 1), u("mgml", "mg/ml", "mg/ml", 1)] },
  { id: "angle", name: { en: "Angle", de: "Winkel" }, base: "deg", units: [u("deg", "degree", "Grad", 1), u("rad", "radian", "Radiant", 180 / Math.PI), u("grad", "gon", "Gon", 0.9), u("turn", "turn", "Umdrehung", 360)] },
  // Fuel: litres per 100 km is the inverse of distance per volume, so it goes through km per litre.
  { id: "fuel", name: { en: "Fuel use", de: "Verbrauch" }, base: "kml", units: [u("l100", "l/100 km", "l/100 km", 1), u("kml", "km/l", "km/l", 1), u("mpg", "mpg (US)", "mpg (US)", 1), u("ukmpg", "mpg (UK)", "mpg (UK)", 1)],
    to: (v, id) => (id === "l100" ? 100 / v : id === "mpg" ? v * US_MPG : id === "ukmpg" ? v * UK_MPG : v), from: (v, id) => (id === "l100" ? 100 / v : id === "mpg" ? v / US_MPG : id === "ukmpg" ? v / UK_MPG : v) },
  { id: "type", name: { en: "Screen and print", de: "Bildschirm und Druck" }, base: "px", units: [u("px", "pixel (CSS)", "Pixel (CSS)", 1), u("rem", "rem (16 px)", "rem (16 px)", 16), u("pt", "point", "Punkt", 96 / 72), u("pc", "pica", "Pica", 16), u("mm", "millimetre", "Millimeter", 96 / 25.4), u("in", "inch", "Zoll", 96)] },
];

export function convert(q: Quantity, v: number, from: string, to: string) {
  if (q.to && q.from) return q.from(q.to(v, from), to);
  const a = q.units.find((x) => x.id === from)?.f, b = q.units.find((x) => x.id === to)?.f;
  return a === undefined || b === undefined ? NaN : (v * a) / b;
}

/* Recipes ------------------------------------------------------------------ */
/** Grams per millilitre for what recipes measure by volume. */
export const DENSITY: { words: string[]; gml: number; name: L }[] = [
  { words: ["mehl", "flour", "weizenmehl"], gml: 0.53, name: { en: "flour", de: "Mehl" } },
  { words: ["puderzucker", "powdered sugar", "icing sugar"], gml: 0.5, name: { en: "icing sugar", de: "Puderzucker" } },
  { words: ["brauner zucker", "brown sugar"], gml: 0.83, name: { en: "brown sugar", de: "brauner Zucker" } },
  { words: ["zucker", "sugar"], gml: 0.85, name: { en: "sugar", de: "Zucker" } },
  { words: ["butter"], gml: 0.91, name: { en: "butter", de: "Butter" } },
  { words: ["öl", "oil", "olivenöl", "olive oil"], gml: 0.92, name: { en: "oil", de: "Öl" } },
  { words: ["milch", "milk", "buttermilch", "buttermilk"], gml: 1.03, name: { en: "milk", de: "Milch" } },
  { words: ["sahne", "cream"], gml: 1.0, name: { en: "cream", de: "Sahne" } },
  { words: ["wasser", "water"], gml: 1.0, name: { en: "water", de: "Wasser" } },
  { words: ["honig", "honey", "sirup", "syrup"], gml: 1.42, name: { en: "honey", de: "Honig" } },
  { words: ["reis", "rice"], gml: 0.85, name: { en: "rice", de: "Reis" } },
  { words: ["haferflocken", "oats", "oatmeal"], gml: 0.41, name: { en: "oats", de: "Haferflocken" } },
  { words: ["kakao", "cocoa"], gml: 0.5, name: { en: "cocoa", de: "Kakao" } },
  { words: ["salz", "salt"], gml: 1.2, name: { en: "salt", de: "Salz" } },
  { words: ["backpulver", "baking powder", "natron", "baking soda"], gml: 0.9, name: { en: "baking powder", de: "Backpulver" } },
  { words: ["nüsse", "nuts", "mandeln", "almonds", "gemahlene mandeln"], gml: 0.45, name: { en: "nuts", de: "Nüsse" } },
  { words: ["joghurt", "yogurt", "quark", "schmand", "sour cream"], gml: 1.03, name: { en: "yogurt", de: "Joghurt" } },
];
const VOL: Record<string, number> = { cup: 236.588, cups: 236.588, tasse: 236.588, tassen: 236.588, c: 236.588, tbsp: 15, tbsps: 15, el: 15, essl: 15, esslöffel: 15, tablespoon: 15, tablespoons: 15, tsp: 5, tsps: 5, tl: 5, teel: 5, teelöffel: 5, teaspoon: 5, teaspoons: 5, ml: 1, cl: 10, dl: 100, l: 1000, liter: 1000, litre: 1000, "fl oz": 29.5735, floz: 29.5735, pint: 473.176, pints: 473.176, prise: 0.4, pinch: 0.4 };
const MASS: Record<string, number> = { g: 1, gramm: 1, gram: 1, grams: 1, kg: 1000, oz: 28.3495, ounce: 28.3495, ounces: 28.3495, lb: 453.592, lbs: 453.592, pound: 453.592, pounds: 453.592, pfund: 500, mg: 0.001 };
const FRACTIONS: Record<string, number> = { "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75, "⅛": 0.125, "⅕": 0.2 };

function amount(s: string, unit = ""): number {
  const t = s.trim().replace(/([0-9])([½⅓⅔¼¾⅛⅕])/, "$1 $2");
  // Nobody weighs "1.500 g" to a thousandth of a gram: three digits before a small unit are thousands.
  if (/^(g|gramm|grams?|ml|mg)$/.test(unit) && /^[1-9]\d{0,2}[.,]\d{3}$/.test(t)) return +t.replace(/[.,]/, "");
  let sum = 0;
  for (const part of t.split(/\s+/)) {
    if (FRACTIONS[part] !== undefined) sum += FRACTIONS[part];
    else if (/^\d+\/\d+$/.test(part)) sum += +part.split("/")[1] ? +part.split("/")[0] / +part.split("/")[1] : NaN;
    else sum += +part.replace(",", ".");
  }
  return sum;
}
/** Steps ("1. Heat the oven"), temperatures, times and sizes do not grow with the number of guests. */
const FIXED = /^\s*(?:\d+[.)]\s|\d+(?:[.,]\d+)?(?:\s*(?:-|–|bis|to)\s*\d+(?:[.,]\d+)?)?\s*(?:°|grad\b|degrees?\b|min\b|min\.|minuten?\b|minutes?\b|mins\b|std\b|stunden?\b|hours?\b|h\b|sek|seconds?\b|tage?\b|days?\b|uhr\b|cm\b|mm\b|inch|zoll\b|%|x\b))/i;
/** The ingredient named at the end of a word wins, the longest name first: "Buttermilch" is milk, not butter. */
const density = (text: string) =>
  DENSITY.flatMap((d) => d.words.filter((w) => new RegExp(`${w}(?!\\p{L})`, "iu").test(text)).map((w) => ({ d, n: w.length }))).sort((x, y) => y.n - x.n)[0]?.d;
const NUM = String.raw`(?:\d*\s?[½⅓⅔¼¾⅛⅕]|\d+\/\d+|\d+(?:[.,]\d+)?(?:\s+\d+\/\d+)?)`;
const LINE = new RegExp(String.raw`^(\s*[-*•]?\s*)(${NUM})(?:\s*(?:-|–|bis|to)\s*(${NUM}))?\s*([a-zA-ZäöüÄÖÜß.]+(?:\s?oz)?)?\.?\s*(.*)$`);

export type RecipeOpts = { from: number; to: number; metric: boolean; lang: "de" | "en" };
export type RecipeLine = { text: string; changed: boolean; note?: string };

const nice = (v: number, lang: "de" | "en", unit = "") => {
  // Litres and kilograms keep their decimals: half of 0.1 l is 0.05 l, not nothing.
  if (/^(kg|l|liter|litre|dl|cl)$/i.test(unit) || v < 0.125 || (/^(g|gramm|grams?|ml|mg)$/i.test(unit) && v < 10)) return Number(v.toPrecision(3)).toLocaleString(lang === "de" ? "de-DE" : "en-GB", { maximumFractionDigits: 4 });
  const r = v >= 100 ? Math.round(v / 5) * 5 : v >= 10 ? Math.round(v) : Math.round(v * 4) / 4;
  const frac: Record<string, string> = { "0.25": "¼", "0.5": "½", "0.75": "¾" };
  const whole = Math.floor(r), f = +(r - whole).toFixed(2);
  if (r < 10 && frac[String(f)]) return `${whole ? whole + " " : ""}${frac[String(f)]}`;
  return r.toLocaleString(lang === "de" ? "de-DE" : "en-GB", { maximumFractionDigits: 2 });
};

export function scaleRecipe(text: string, o: RecipeOpts): RecipeLine[] {
  const k = o.to / o.from;
  return text.split("\n").map((line) => {
    const m = line.match(LINE);
    if (!m || !line.trim() || FIXED.test(line)) return { text: line, changed: false };
    const [, lead, a1, a2, unitRaw = "", rest] = m;
    const unit = unitRaw.toLowerCase().replace(/\.$/, "");
    let v1 = amount(a1, unit) * k, v2 = a2 ? amount(a2, unit) * k : undefined;
    if (!Number.isFinite(v1)) return { text: line, changed: false };
    let outUnit = unitRaw;
    let note: string | undefined;
    if (o.metric && (VOL[unit] !== undefined || MASS[unit] !== undefined) && !["g", "kg", "ml", "l", "cl", "dl", "mg"].includes(unit)) {
      const dens = density(rest);
      if (MASS[unit] !== undefined) {
        v1 *= MASS[unit];
        if (v2 !== undefined) v2 *= MASS[unit];
        outUnit = "g";
      } else if (unit === "prise" || unit === "pinch" || unit === "tl" || unit === "el" || ((unit === "tsp" || unit === "tbsp" || unit.startsWith("tea") || unit.startsWith("table")) && v1 < 4)) {
        // Spoons stay spoons, they are easier to measure than 3 g.
        outUnit = unitRaw;
      } else if (dens) {
        v1 *= VOL[unit] * dens.gml;
        if (v2 !== undefined) v2 *= VOL[unit] * dens.gml;
        outUnit = "g";
        note = dens.name[o.lang];
      } else {
        v1 *= VOL[unit];
        if (v2 !== undefined) v2 *= VOL[unit];
        outUnit = "ml";
      }
    }
    if (k === 1 && outUnit === unitRaw) return { text: line, changed: false };
    const amt = v2 !== undefined ? `${nice(v1, o.lang, outUnit)}–${nice(v2, o.lang, outUnit)}` : nice(v1, o.lang, outUnit);
    return { text: `${lead}${amt}${outUnit ? " " + outUnit : ""}${rest ? " " + rest : ""}`, changed: true, note };
  });
}
