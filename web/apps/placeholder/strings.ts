const fEn = { id: "ID", first: "First name", last: "Last name", email: "E-mail", phone: "Phone", street: "Street", zip: "Postcode", city: "City", birthday: "Birthday", iban: "IBAN", company: "Company", job: "Job", amount: "Amount", date: "Date", uuid: "UUID", active: "Active" };
const fDe = { id: "ID", first: "Vorname", last: "Nachname", email: "E-Mail", phone: "Telefon", street: "Straße", zip: "PLZ", city: "Ort", birthday: "Geburtstag", iban: "IBAN", company: "Firma", job: "Beruf", amount: "Betrag", date: "Datum", uuid: "UUID", active: "Aktiv" };
export const S = {
  en: {
    mode: "Mode", modes: { text: "Filler text", data: "Test data", image: "Placeholder image" }, again: "New",
    kind: "Kind", blind: "German with umlauts", unit: "Unit", units: { p: "Paragraphs", s: "Sentences", w: "Words" }, amount: "How many", start: "Start with “Lorem ipsum”", html: "Wrap in <p>",
    words: (n: number) => `${n} words`,
    rows: "Rows", format: "Format", fmts: { csv: "CSV", json: "JSON", sql: "SQL", md: "Markdown" }, dataLang: "Names", german: "German", english: "English", fields: "Fields", f: fEn,
    records: (n: number) => `${n} records`,
    dataNote: "All people are made up. E-mails use example.com (never delivered), IBANs have valid check digits but a bank code that does not exist, and phone numbers come from the range kept free for films, so they cannot belong to anyone. The same settings and link give the same data.",
    size: "Size", width: "Width", height: "Height", bg: "Background", fg: "Text", label: "Label", preview: (w: number, h: number) => `Placeholder ${w} by ${h}`,
  },
  de: {
    mode: "Modus", modes: { text: "Blindtext", data: "Testdaten", image: "Platzhalterbild" }, again: "Neu",
    kind: "Art", blind: "Deutsch mit Umlauten", unit: "Einheit", units: { p: "Absätze", s: "Sätze", w: "Wörter" }, amount: "Anzahl", start: "Mit „Lorem ipsum“ beginnen", html: "In <p> einpacken",
    words: (n: number) => `${n} Wörter`,
    rows: "Zeilen", format: "Format", fmts: { csv: "CSV", json: "JSON", sql: "SQL", md: "Markdown" }, dataLang: "Namen", german: "Deutsch", english: "Englisch", fields: "Felder", f: fDe,
    records: (n: number) => `${n} Datensätze`,
    dataNote: "Alle Personen sind erfunden. E-Mails nutzen example.com (wird nie zugestellt), IBANs haben gültige Prüfziffern, aber eine Bankleitzahl, die es nicht gibt, und Telefonnummern stammen aus dem Bereich für Filme. Sie gehören deshalb niemandem. Gleiche Einstellungen und Links ergeben dieselben Daten.",
    size: "Größe", width: "Breite", height: "Höhe", bg: "Hintergrund", fg: "Schrift", label: "Beschriftung", preview: (w: number, h: number) => `Platzhalter ${w} mal ${h}`,
  },
};
