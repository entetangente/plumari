const holEn = { newYear: "New Year's Day", epiphany: "Epiphany", women: "International Women's Day", liberation: "Liberation Day", uprising: "Anniversary of the 1953 uprising", goodFri: "Good Friday", easterSun: "Easter Sunday", easterMon: "Easter Monday", labour: "Labour Day", ascension: "Ascension Day", whitSun: "Whit Sunday", whitMon: "Whit Monday", corpus: "Corpus Christi", assumption: "Assumption Day", children: "World Children's Day", unity: "Day of German Unity", reformation: "Reformation Day", allSaints: "All Saints' Day", repentance: "Day of Repentance and Prayer", xmas1: "Christmas Day", xmas2: "Boxing Day", stephen: "St Stephen's Day", immaculate: "Immaculate Conception", nationalAT: "Austrian National Day", nationalCH: "Swiss National Day" };
const holDe = { newYear: "Neujahr", epiphany: "Heilige Drei Könige", women: "Internationaler Frauentag", liberation: "Tag der Befreiung", uprising: "75. Jahrestag des Aufstandes vom 17. Juni 1953", goodFri: "Karfreitag", easterSun: "Ostersonntag", easterMon: "Ostermontag", labour: "Tag der Arbeit", ascension: "Christi Himmelfahrt", whitSun: "Pfingstsonntag", whitMon: "Pfingstmontag", corpus: "Fronleichnam", assumption: "Mariä Himmelfahrt", children: "Weltkindertag", unity: "Tag der Deutschen Einheit", reformation: "Reformationstag", allSaints: "Allerheiligen", repentance: "Buß- und Bettag", xmas1: "1. Weihnachtstag", xmas2: "2. Weihnachtstag", stephen: "Stefanitag", immaculate: "Mariä Empfängnis", nationalAT: "Nationalfeiertag", nationalCH: "Bundesfeiertag" };
const regDe = { none: "Ohne Feiertage", BW: "Baden-Württemberg", BY: "Bayern", BE: "Berlin", BB: "Brandenburg", HB: "Bremen", HH: "Hamburg", HE: "Hessen", MV: "Mecklenburg-Vorpommern", NI: "Niedersachsen", NW: "Nordrhein-Westfalen", RP: "Rheinland-Pfalz", SL: "Saarland", SN: "Sachsen", ST: "Sachsen-Anhalt", SH: "Schleswig-Holstein", TH: "Thüringen", AT: "Österreich", CH: "Schweiz" };
const regEn = { ...regDe, none: "No holidays", BY: "Bavaria", HE: "Hesse", MV: "Mecklenburg-Western Pomerania", NI: "Lower Saxony", NW: "North Rhine-Westphalia", RP: "Rhineland-Palatinate", SN: "Saxony", ST: "Saxony-Anhalt", TH: "Thuringia", AT: "Austria", CH: "Switzerland" };
const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
export const S = {
  en: {
    mode: "Mode", modes: { diff: "Between dates", add: "Add or subtract", year: "Holidays" },
    region: "Holidays for", regions: regEn, workWeek: "Working days", wd: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
    from: "From", to: "To", swap: "Swap dates", fromToday: "From today", toYearEnd: "To the end of the year", incl: "Count the last day too",
    result: "Result", days: "Days", workdays: "Working days", weeks: "Weeks", calendar: "On the calendar", until: "until",
    backwards: "the end lies before the start", noRegion: "without public holidays", minusHolidays: (k: number) => `${n(k, "holiday", "holidays")} left out`, plusDays: (k: number) => `and ${n(k, "day", "days")}`,
    ymd: (y: number, m: number, d: number) => [y && n(y, "year", "years"), m && n(m, "month", "months"), (d || (!y && !m)) && n(d, "day", "days")].filter(Boolean).join(", "),
    start: "Start", amount: "Amount", unit: "Unit", units: { days: "days", workdays: "working days", weeks: "weeks", months: "months", years: "years" }, plus: "Later", minus: "Earlier",
    facts: (w: number, d: number, of: number) => `week ${w}, day ${d} of ${of}`,
    isHoliday: (h: string) => `This is a public holiday: ${h}.`, notWorkday: "This is not a working day in your week.",
    year: "Year", holidaysIn: (y: number, r: string) => `${y}, ${r}`, pickRegion: "Pick a state or country above.", kw: (w: number) => `week ${w}`, weekend: "weekend",
    yearSummary: (k: number) => `This year has ${k} working days from Monday to Friday.`,
    exportIcs: "Calendar (.ics)", csvHead: "Date;Holiday", federalOnly: "Austria and Switzerland: nationwide holidays only, regional ones are not included.",
    hol: holEn,
  },
  de: {
    mode: "Modus", modes: { diff: "Zwischen zwei Daten", add: "Addieren oder abziehen", year: "Feiertage" },
    region: "Feiertage für", regions: regDe, workWeek: "Arbeitstage", wd: ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"],
    from: "Von", to: "Bis", swap: "Daten tauschen", fromToday: "Ab heute", toYearEnd: "Bis Jahresende", incl: "Letzten Tag mitzählen",
    result: "Ergebnis", days: "Tage", workdays: "Arbeitstage", weeks: "Wochen", calendar: "Im Kalender", until: "bis",
    backwards: "das Ende liegt vor dem Anfang", noRegion: "ohne Feiertage", minusHolidays: (k: number) => `${n(k, "Feiertag", "Feiertage")} abgezogen`, plusDays: (k: number) => `und ${n(k, "Tag", "Tage")}`,
    ymd: (y: number, m: number, d: number) => [y && n(y, "Jahr", "Jahre"), m && n(m, "Monat", "Monate"), (d || (!y && !m)) && n(d, "Tag", "Tage")].filter(Boolean).join(", "),
    start: "Start", amount: "Anzahl", unit: "Einheit", units: { days: "Tage", workdays: "Arbeitstage", weeks: "Wochen", months: "Monate", years: "Jahre" }, plus: "Später", minus: "Früher",
    facts: (w: number, d: number, of: number) => `KW ${w}, Tag ${d} von ${of}`,
    isHoliday: (h: string) => `Das ist ein Feiertag: ${h}.`, notWorkday: "Das ist in deiner Woche kein Arbeitstag.",
    year: "Jahr", holidaysIn: (y: number, r: string) => `${y}, ${r}`, pickRegion: "Wähle oben ein Bundesland oder Land.", kw: (w: number) => `KW ${w}`, weekend: "Wochenende",
    yearSummary: (k: number) => `Dieses Jahr hat ${k} Arbeitstage von Montag bis Freitag.`,
    exportIcs: "Kalender (.ics)", csvHead: "Datum;Feiertag", federalOnly: "Österreich und Schweiz: nur landesweite Feiertage, regionale fehlen.",
    hol: holDe,
  },
};
