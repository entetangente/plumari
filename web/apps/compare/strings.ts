import type { ListResult } from "./lib";

export const S = {
  en: {
    mode: "Mode", modes: { diff: "Texts", lists: "Lists" },
    a: "Original", b: "Changed", diff: "Differences", view: "View", split: "Side by side", unified: "One column",
    ws: "Ignore spaces", caseless: "Ignore case", empty: "Ignore empty lines", commas: "Commas separate too",
    swap: "Swap sides", nextChange: "Next change", prevChange: "Previous change", copyDiff: "Copy patch",
    same: "Both texts are identical.", sameIgnoring: "No differences with these settings.",
    added: "added", removed: "removed",
    blocks: (n: number) => (n === 1 ? "1 change" : `${n} changes`),
    exportDiff: "Patch (.diff)", exportCsv: "Comparison (.csv)",
    onlyA: "Only in the original", onlyB: "Only in the new list", both: "In both", none: "Nothing here.",
    listSummary: (r: ListResult) => `${r.onlyA.length + r.both.length} and ${r.onlyB.length + r.both.length} distinct entries, ${r.both.length} in common.${r.dupA + r.dupB ? ` ${r.dupA + r.dupB} duplicates were ignored.` : ""}`,
  },
  de: {
    mode: "Modus", modes: { diff: "Texte", lists: "Listen" },
    a: "Original", b: "Geändert", diff: "Unterschiede", view: "Ansicht", split: "Nebeneinander", unified: "Eine Spalte",
    ws: "Leerzeichen ignorieren", caseless: "Groß und klein egal", empty: "Leere Zeilen ignorieren", commas: "Auch Kommas trennen",
    swap: "Seiten tauschen", nextChange: "Nächste Änderung", prevChange: "Vorige Änderung", copyDiff: "Patch kopieren",
    same: "Beide Texte sind identisch.", sameIgnoring: "Mit diesen Einstellungen gibt es keine Unterschiede.",
    added: "hinzugefügt", removed: "entfernt",
    blocks: (n: number) => (n === 1 ? "1 Änderung" : `${n} Änderungen`),
    exportDiff: "Patch (.diff)", exportCsv: "Vergleich (.csv)",
    onlyA: "Nur im Original", onlyB: "Nur in der neuen Liste", both: "In beiden", none: "Hier ist nichts.",
    listSummary: (r: ListResult) => `${r.onlyA.length + r.both.length} und ${r.onlyB.length + r.both.length} verschiedene Einträge, ${r.both.length} gemeinsam.${r.dupA + r.dupB ? ` ${r.dupA + r.dupB} doppelte wurden ignoriert.` : ""}`,
  },
};
