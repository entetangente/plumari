import type { Kind, Note, Quality, Why } from "./formats";

type Str = {
  drop: string; dropText: string; choose: string; add: string; clear: string; remove: (n: string) => string; more: string; to: (k: string) => string;
  kinds: Record<Kind, [one: string, many: string]>;
  quality: string; qualities: Record<Quality, string>;
  go: (n: number) => string; stop: string; working: (p: number) => string; waiting: string; save: string; saveName: (n: string) => string; zip: string; zipName: string; parts: (n: number) => string;
  done: (ok: number, all: number) => string; same: string; reading: string;
  unknown: string; old: string; notes: Record<Note, string>; errors: Record<Why, string>;
};
export const S: Record<"en" | "de", Str> = {
  en: {
    drop: "Drop files here", dropText: "Sound, video, pictures, documents, tables and subtitles. Several at once is fine, also mixed.", choose: "Choose files", add: "Add files", clear: "Remove all", remove: (n) => `Remove ${n}`, more: "More", to: (k) => `Convert ${k} to`,
    kinds: { image: ["picture", "pictures"], motion: ["animated GIF", "animated GIFs"], video: ["video", "videos"], audio: ["sound file", "sound files"], doc: ["document", "documents"], pdf: ["PDF", "PDFs"], slides: ["presentation", "presentations"], table: ["table", "tables"], data: ["data file", "data files"], subs: ["subtitle file", "subtitle files"] },
    quality: "Quality", qualities: { high: "High", medium: "Medium", low: "Small file" },
    go: (n) => (n === 1 ? "Convert 1 file" : `Convert ${n} files`), stop: "Stop", working: (p) => `${p} %`, waiting: "Waiting", save: "Save", saveName: (n) => `Save ${n}`, zip: "Save all as ZIP", zipName: "plumari-converted.zip", parts: (n) => `${n} pictures`,
    done: (ok, all) => (ok === all ? `${ok === 1 ? "1 file" : `${ok} files`} done.` : `${ok} of ${all} files done.`), same: "Already in this format", reading: "Looking at the files…",
    unknown: "This kind of file cannot be converted here.",
    old: "This older or closed format cannot be opened here. Save it as DOCX, XLSX, PPTX or PDF in the program it comes from, then it works.",
    notes: {
      frame: "Only the first picture of the animation is kept.", page: "Only the first picture in the file was converted.", sheet: "The file has several sheets. Only the first one with content was converted.", plain: "Only the text was taken over, without the layout.",
      signs: "Some characters are missing in the font and were replaced by □ or a similar letter.", pictures: "Some pictures could not be taken over.", formulas: "Formulas were taken over as plain text.", slides: "Only the text of the slides was taken over, without their design.",
      clip: "A GIF gets very large, so only the first 20 seconds were taken.", layout: "The PDF has a simple layout of its own. It does not look exactly like the original.", empty: "The file has hardly any text in it.", hevc: "The picture stays in HEVC (H.265), because this device cannot read it. Some players on Windows do not show it.",
    },
    errors: {
      read: "The file is damaged or its content does not match its name.", write: "This device cannot write that format. Try another one.", hevc: "The video uses HEVC (H.265), which this device cannot play. On an iPhone, Settings, Camera, Formats, Most Compatible avoids this for new videos.",
      locked: "The file is protected with a password. Remove the password first.", scan: "This PDF is a scan and holds no text. Read the text with “Scan and Read Text” first.", large: "There is not enough memory for this file.", script: "The PDF font does not have the letters of this script. Word or HTML work.",
      shape: "There is nothing in this file that fits the chosen format.", canceled: "Stopped", other: "That did not work. Another format may do.",
    },
  },
  de: {
    drop: "Dateien hier ablegen", dropText: "Ton, Video, Bilder, Dokumente, Tabellen und Untertitel. Auch mehrere auf einmal und gemischt.", choose: "Dateien wählen", add: "Dateien hinzufügen", clear: "Alle entfernen", remove: (n) => `${n} entfernen`, more: "Weitere", to: (k) => `${k} umwandeln in`,
    kinds: { image: ["Bild", "Bilder"], motion: ["animiertes GIF", "animierte GIFs"], video: ["Video", "Videos"], audio: ["Tondatei", "Tondateien"], doc: ["Dokument", "Dokumente"], pdf: ["PDF", "PDFs"], slides: ["Präsentation", "Präsentationen"], table: ["Tabelle", "Tabellen"], data: ["Datendatei", "Datendateien"], subs: ["Untertitel-Datei", "Untertitel-Dateien"] },
    quality: "Qualität", qualities: { high: "Hoch", medium: "Mittel", low: "Kleine Datei" },
    go: (n) => (n === 1 ? "1 Datei umwandeln" : `${n} Dateien umwandeln`), stop: "Abbrechen", working: (p) => `${p} %`, waiting: "Wartet", save: "Speichern", saveName: (n) => `${n} speichern`, zip: "Alle als ZIP speichern", zipName: "plumari-umgewandelt.zip", parts: (n) => `${n} Bilder`,
    done: (ok, all) => (ok === all ? `${ok === 1 ? "1 Datei" : `${ok} Dateien`} fertig.` : `${ok} von ${all} Dateien fertig.`), same: "Hat dieses Format schon", reading: "Dateien werden angesehen…",
    unknown: "Diese Art Datei lässt sich hier nicht umwandeln.",
    old: "Dieses ältere oder geschlossene Format lässt sich hier nicht öffnen. Speichere die Datei in ihrem Programm als DOCX, XLSX, PPTX oder PDF, dann geht es.",
    notes: {
      frame: "Von der Animation bleibt nur das erste Bild.", page: "Nur das erste Bild in der Datei wurde umgewandelt.", sheet: "Die Datei hat mehrere Blätter. Umgewandelt wurde nur das erste mit Inhalt.", plain: "Übernommen wurde nur der Text, ohne die Gestaltung.",
      signs: "Einige Zeichen fehlen in der Schrift und wurden durch □ oder einen ähnlichen Buchstaben ersetzt.", pictures: "Einige Bilder ließen sich nicht übernehmen.", formulas: "Formeln wurden als einfacher Text übernommen.", slides: "Übernommen wurde nur der Text der Folien, ohne ihre Gestaltung.",
      clip: "Ein GIF wird sehr groß, deshalb wurden nur die ersten 20 Sekunden genommen.", layout: "Das PDF hat ein eigenes, einfaches Layout. Es sieht nicht genau aus wie das Original.", empty: "In der Datei steht kaum Text.", hevc: "Das Bild bleibt in HEVC (H.265), weil dieses Gerät es nicht lesen kann. Manche Player unter Windows zeigen es nicht an.",
    },
    errors: {
      read: "Die Datei ist beschädigt oder ihr Inhalt passt nicht zum Namen.", write: "Dieses Gerät kann das Format nicht schreiben. Versuch ein anderes.", hevc: "Das Video nutzt HEVC (H.265), das dieses Gerät nicht abspielen kann. Am iPhone hilft für neue Videos: Einstellungen, Kamera, Formate, Maximale Kompatibilität.",
      locked: "Die Datei ist mit einem Passwort geschützt. Entferne zuerst das Passwort.", scan: "Dieses PDF ist ein Scan und enthält keinen Text. Lies den Text zuerst mit „Scannen und Text lesen“ aus.", large: "Für diese Datei reicht der Speicher nicht.", script: "Der PDF-Schrift fehlen die Buchstaben dieser Sprache. Word oder HTML gehen.",
      shape: "In dieser Datei ist nichts, was zum gewählten Format passt.", canceled: "Abgebrochen", other: "Das hat nicht geklappt. Vielleicht geht ein anderes Format.",
    },
  },
};
