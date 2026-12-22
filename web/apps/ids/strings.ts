const big = (n: number, lang: "de" | "en") => (n >= 1e12 ? n.toExponential(1).replace("e+", " × 10^") : Math.round(n).toLocaleString(lang === "de" ? "de-DE" : "en-GB"));
export const S = {
  en: {
    mode: "Mode", modes: { make: "Make", inspect: "Inspect" }, kind: "Type",
    kinds: { v4: "UUID v4", v7: "UUID v7", ulid: "ULID", nano: "Nano ID" },
    count: "How many", again: "New", upper: "Uppercase", hyphens: "Hyphens", size: "Length", alphabet: "Characters",
    alphas: { url: "URL-safe (A-Z a-z 0-9 _ -)", alnum: "Letters and digits", lower: "Lowercase and digits", nolook: "No look-alikes", hex: "Hex", digits: "Digits only" },
    wrap: "Wrap", wraps: { none: "Plain", braces: "{ braces }", quotes: "\"quotes\"", urn: "urn:uuid:" },
    about: { v4: "v4 is pure chance. The usual choice when order does not matter.", v7: "v7 starts with the time, so new IDs sort last. Databases index them faster than v4.", ulid: "ULID: time first like v7, 26 characters without confusing letters.", nano: "Nano ID: short, URL-safe and as long as you like." },
    safe: (bits: number, n: number, lang: "de" | "en") => `${bits} random bits: you can make about ${big(n, lang)} before a duplicate has a 1 % chance.`,
    paste: "IDs", pasteHint: "Paste UUIDs, ULIDs, ObjectIds or Snowflake IDs, one per line.", pasteEmpty: "Paste IDs on the left. plumari tells you the type, the version and when they were made.",
    found: "What they say", unknown: "Not recognised", random: "random, contains no time",
    made: (d: string) => `made ${d}`, variant: (v: string) => `variant ${v}`, notes: { nil: "the nil UUID (all zeros)", max: "the max UUID (all F)" },
  },
  de: {
    mode: "Modus", modes: { make: "Erzeugen", inspect: "Untersuchen" }, kind: "Art",
    kinds: { v4: "UUID v4", v7: "UUID v7", ulid: "ULID", nano: "Nano ID" },
    count: "Anzahl", again: "Neu", upper: "Großbuchstaben", hyphens: "Bindestriche", size: "Länge", alphabet: "Zeichen",
    alphas: { url: "URL-sicher (A-Z a-z 0-9 _ -)", alnum: "Buchstaben und Ziffern", lower: "Kleinbuchstaben und Ziffern", nolook: "Ohne Verwechsler", hex: "Hex", digits: "Nur Ziffern" },
    wrap: "Einfassen", wraps: { none: "Ohne", braces: "{ Klammern }", quotes: "„Anführungszeichen“", urn: "urn:uuid:" },
    about: { v4: "v4 ist reiner Zufall. Die übliche Wahl, wenn die Reihenfolge egal ist.", v7: "v7 beginnt mit der Uhrzeit, neue IDs sortieren sich also hinten ein. Datenbanken indizieren sie schneller als v4.", ulid: "ULID: Zeit vorne wie bei v7, 26 Zeichen ohne verwechselbare Buchstaben.", nano: "Nano ID: kurz, URL-sicher und so lang, wie du willst." },
    safe: (bits: number, n: number, lang: "de" | "en") => `${bits} Bit Zufall: Du kannst etwa ${big(n, lang)} erzeugen, bevor eine Dopplung zu 1 % wahrscheinlich ist.`,
    paste: "IDs", pasteHint: "UUIDs, ULIDs, ObjectIds oder Snowflake-IDs einfügen, eine pro Zeile.", pasteEmpty: "Füge links IDs ein. plumari sagt dir Art, Version und wann sie entstanden sind.",
    found: "Was sie verraten", unknown: "Nicht erkannt", random: "zufällig, enthält keine Zeit",
    made: (d: string) => `entstanden ${d}`, variant: (v: string) => `Variante ${v}`, notes: { nil: "die Nil-UUID (nur Nullen)", max: "die Max-UUID (nur F)" },
  },
};
