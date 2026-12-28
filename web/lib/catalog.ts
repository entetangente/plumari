import type { Locale, L10n } from "./i18n";
import { SEARCH_WORDS } from "./search-words";
import { categoryIdFromSlug, categorySlug, toolSlug } from "./slugs";

export type CatId = "dev" | "calc" | "files" | "text" | "design" | "everyday";

export type Category = {
  id: CatId;
  name: string;
  desc: L10n;
  long: L10n;
};

/** Order is the order of the vane bands in the logo, read from the shaft to the tip
 *  is everyday → calc. On pages we list them by how often people need them. */
export const CATEGORIES: Category[] = [
  {
    id: "dev",
    name: "Dev",
    desc: { en: "Format, encode, decode and test code and data.", de: "Code und Daten formatieren, kodieren, dekodieren und testen." },
    long: {
      en: "Formatters, encoders and inspectors for the small jobs between real work. Everything runs on your device, so tokens and payloads stay with you.",
      de: "Formatierer, Encoder und Prüfwerkzeuge für die kleinen Aufgaben zwischendurch. Alles läuft auf dem Gerät, Tokens und Daten bleiben bei dir.",
    },
  },
  {
    id: "calc",
    name: "Calculate",
    desc: { en: "Percentages, units, dates and money, done right.", de: "Prozente, Einheiten, Daten und Geld, richtig gerechnet." },
    long: {
      en: "Clear inputs, a result you can read at a glance, and the formula behind it when you want to check.",
      de: "Klare Eingaben, ein Ergebnis auf einen Blick und auf Wunsch die Formel dahinter.",
    },
  },
  {
    id: "files",
    name: "Files",
    desc: { en: "Convert, compress and combine files on your device.", de: "Dateien auf dem Gerät umwandeln, verkleinern und zusammenfügen." },
    long: {
      en: "Your files are processed on your own device. Nothing is uploaded. Documents stay on this device until you delete them.",
      de: "Deine Dateien werden auf deinem Gerät verarbeitet. Nichts wird hochgeladen. Dokumente bleiben auf diesem Gerät, bis du sie löschst.",
    },
  },
  {
    id: "text",
    name: "Text",
    desc: { en: "Count, compare, clean and transform text.", de: "Text zählen, vergleichen, bereinigen und umwandeln." },
    long: {
      en: "Roomy text areas and instant results for counting, comparing and reshaping text.",
      de: "Großzügige Textfelder und sofortige Ergebnisse zum Zählen, Vergleichen und Umformen von Text.",
    },
  },
  {
    id: "design",
    name: "Design",
    desc: { en: "Colours, contrast and graphics for designers.", de: "Farben, Kontraste und Grafiken für Gestalter." },
    long: {
      en: "Live previews and direct controls for colour, contrast and vector work.",
      de: "Live-Vorschau und direkte Regler für Farbe, Kontrast und Vektorgrafik.",
    },
  },
  {
    id: "everyday",
    name: "Everyday",
    desc: { en: "Small helpers for everyday life.", de: "Kleine Helfer für den Alltag." },
    long: {
      en: "QR codes, passwords, time zones and the other little things that come up during a day.",
      de: "QR-Codes, Passwörter, Zeitzonen und die anderen kleinen Dinge, die im Alltag anfallen.",
    },
  },
];

export type Tool = {
  id: string;
  cat: CatId;
  pop: number;
  added: string;
  updated?: string;
  name: L10n;
  desc: L10n;
  keywords: string;
  /** true = everything happens in the browser */
  local: boolean;
};

type Raw = [string, CatId, number, string, string, string, string, string, string];

const RAW: Raw[] = [
  ["json-formatter", "dev", 98, "2026-12-10", "JSON Formatter", "Format, validate and minify JSON with clear error messages.", "JSON-Formatter", "JSON formatieren, validieren und minifizieren, mit klaren Fehlermeldungen.", "json pretty beautify validate minify lint"],
  ["base64", "dev", 90, "2026-06-02", "Base64 Encode/Decode", "Convert text to and from Base64.", "Base64 kodieren/dekodieren", "Text in Base64 umwandeln und zurück.", "base64 encode decode b64"],
  ["url-encode", "dev", 70, "2026-05-14", "URL Encoder", "Encode and decode URL components safely.", "URL-Encoder", "URL-Bestandteile sicher kodieren und dekodieren.", "url uri percent encode decode"],
  ["uuid", "dev", 74, "2026-04-20", "UUID Generator", "Generate v4 and v7 UUIDs in bulk.", "UUID-Generator", "UUIDs (v4 und v7) in großer Zahl erzeugen.", "uuid guid id random"],
  ["jwt-decoder", "dev", 66, "2026-12-01", "JWT Decoder", "Inspect the header and payload of a JSON Web Token.", "JWT-Decoder", "Header und Payload eines JSON Web Tokens ansehen.", "jwt token decode bearer"],
  ["regex-tester", "dev", 72, "2026-03-08", "Regex Tester", "Test regular expressions against your text with live matches.", "Regex-Tester", "Reguläre Ausdrücke mit Live-Treffern testen.", "regex regexp regular expression match"],
  ["percentage", "calc", 95, "2026-02-11", "Percentage Calculator", "Percent of, change and difference in one place.", "Prozentrechner", "Prozentwert, Veränderung und Differenz an einem Ort.", "percent prozent percentage rate"],
  ["unit-converter", "calc", 88, "2026-02-11", "Unit Converter", "Length, weight, temperature, volume and more.", "Einheitenumrechner", "Länge, Gewicht, Temperatur, Volumen und mehr.", "unit einheit convert umrechnen length weight temperature"],
  ["date-diff", "calc", 61, "2026-07-19", "Date Difference", "Days, weeks and working days between two dates.", "Datumsdifferenz", "Tage, Wochen und Arbeitstage zwischen zwei Daten.", "date datum days tage weeks between"],
  ["vat", "calc", 68, "2026-11-24", "VAT Calculator", "Add or remove VAT at any rate.", "MwSt.-Rechner", "Mehrwertsteuer zu jedem Satz hinzufügen oder abziehen.", "vat mwst ust tax steuer netto brutto"],
  ["image-compress", "files", 92, "2026-01-30", "Image Compressor", "Shrink JPG, PNG and WebP files without uploading them.", "Bildkomprimierer", "JPG, PNG und WebP verkleinern, ohne Upload.", "image bild compress jpg jpeg png webp shrink"],
  ["convert-files", "files", 96, "2026-12-27", "Convert Files", "Turn sound, video, pictures, documents and tables into another format, many at once.", "Dateien umwandeln", "Ton, Video, Bilder, Dokumente und Tabellen in ein anderes Format bringen, auch viele auf einmal.", "convert converter konverter konvertieren umwandeln wandeln format file datei mp3 wav flac m4a ogg mp4 avi wmv mov mkv gif heic jpg png webp tiff pdf word docx odt rtf epub txt pptx xlsx ods yaml xml srt vtt"],
  ["image-convert", "files", 77, "2026-12-14", "Image Converter", "Convert images between JPG, PNG and WebP.", "Bildkonverter", "Bilder zwischen JPG, PNG und WebP umwandeln.", "image bild convert webp png jpg format"],
  ["pdf-merge", "files", 80, "2026-09-02", "PDF Merger", "Combine several PDFs into one file.", "PDFs zusammenfügen", "Mehrere PDFs zu einer Datei verbinden.", "pdf merge combine zusammenfügen join"],
  ["pdf-to-table", "files", 57, "2026-12-23", "PDF to Table", "Take tables and notes out of a PDF, check them and work on.", "PDF zu Tabelle", "Tabellen und Notizen aus einem PDF holen, prüfen und weiterbearbeiten.", "pdf table tabelle extract"],
  ["text-to-table", "text", 55, "2026-12-23", "Text to Table", "Paste text and get a table for Word, Excel or CSV.", "Text zu Tabelle", "Text einfügen und eine Tabelle für Word, Excel oder CSV bekommen.", "text table tabelle paste einfügen"],
  ["pdf-scan", "files", 56, "2026-12-23", "Scan and Read Text", "Straighten photos of paper and read their text, on your device.", "Scannen und Text lesen", "Fotos von Papier gerade ziehen und den Text lesen, auf deinem Gerät.", "scan ocr texterkennung"],
  ["pdf-compress", "files", 78, "2026-12-23", "PDF Compressor", "Make a PDF small enough to send, text stays sharp.", "PDF verkleinern", "Ein PDF so klein machen, dass es sich verschicken lässt.", "pdf compress verkleinern komprimieren kleiner"],
  ["csv-json", "files", 58, "2026-08-21", "Edit Table", "Open Excel and CSV files, sort, filter and clean them, and convert them, also to JSON.", "Tabelle bearbeiten", "Excel- und CSV-Dateien öffnen, sortieren, filtern, aufräumen und umwandeln, auch in JSON.", "csv to json csv zu json json table tabelle convert spreadsheet"],
  ["word-counter", "text", 91, "2026-01-30", "Write and Check Text", "Write or paste a text, count its words and see how easy it is to read.", "Text schreiben und prüfen", "Text schreiben oder einfügen, Wörter zählen und sehen, wie gut er sich liest.", "word counter wortzähler word count wörter zeichen characters reading time"],
  ["case-converter", "text", 73, "2026-03-30", "Clean Up Text", "Remove duplicate lines and extra spaces, sort, replace, and change upper and lower case.", "Text aufräumen", "Doppelte Zeilen und Leerzeichen entfernen, sortieren, ersetzen und Groß- und Kleinschreibung ändern.", "case converter schreibweise ändern upper lower gross klein camel snake kebab title"],
  ["diff-checker", "text", 69, "2026-12-05", "Text Diff", "Compare two texts and see every change.", "Textvergleich", "Zwei Texte vergleichen und jede Änderung sehen.", "diff compare vergleich changes"],
  ["lorem", "text", 55, "2026-04-02", "Lorem Ipsum", "Placeholder text in exactly the length you need.", "Lorem Ipsum", "Blindtext in genau der gewünschten Länge.", "lorem ipsum placeholder blindtext dummy"],
  ["color-converter", "design", 86, "2026-05-05", "Color Converter", "HEX, RGB, HSL and OKLCH side by side.", "Farbkonverter", "HEX, RGB, HSL und OKLCH nebeneinander.", "color colour farbe hex rgb hsl oklch convert"],
  ["contrast-checker", "design", 71, "2026-12-12", "Contrast Checker", "Check text colours against WCAG 2.2.", "Kontrastprüfer", "Textfarben gegen WCAG 2.2 prüfen.", "contrast kontrast wcag a11y accessibility"],
  ["svg-optimizer", "design", 60, "2026-06-28", "SVG Optimizer", "Clean up and shrink SVG files.", "SVG-Optimierer", "SVG-Dateien bereinigen und verkleinern.", "svg optimize minify vector"],
  ["qr-code", "everyday", 94, "2026-01-30", "QR Code Generator", "QR codes for links, Wi-Fi and plain text.", "QR-Code-Generator", "QR-Codes für Links, WLAN und Text.", "qr code wifi wlan link"],
  ["password", "everyday", 87, "2026-02-20", "Password Generator", "Strong, random passwords, made on your device.", "Passwort-Generator", "Starke, zufällige Passwörter, erzeugt auf deinem Gerät.", "password passwort generator random secure"],
  ["timezone", "everyday", 63, "2026-10-10", "Time Zone Converter", "Find a meeting time across time zones.", "Zeitzonenrechner", "Eine Uhrzeit über Zeitzonen hinweg finden.", "time zone zeitzone uhrzeit meeting utc"],
  ["grade-calculator", "calc", 82, "2026-12-23", "Grade Calculator", "Average weighted by ECTS, the grades you still need, and grades from abroad.", "Notenrechner", "Notenschnitt nach ECTS, nötige Noten für dein Ziel und Noten aus dem Ausland umrechnen.", "grade average gpa ects notenschnitt notendurchschnitt durchschnitt note noten studium bayerische formel bavarian formula abschlussnote uni"],
  ["study-timer", "everyday", 79, "2026-12-23", "Study Timer", "Study in rounds with breaks in between, with a sound at the end.", "Lerntimer", "In Runden lernen, mit Pausen dazwischen und einem Ton am Ende.", "pomodoro timer study focus lernen pause konzentration countdown break studium wecker"],
  ["academic-style", "text", 83, "2026-12-23", "Academic Style", "Check whether a paper sounds academic, with everyday language, missing references and specialist terms marked.", "Wissenschaftlicher Stil", "Prüfen, ob eine Arbeit wissenschaftlich klingt, mit markierter Umgangssprache, fehlenden Belegen und Fachwörtern.", "academic writing style jargon wissenschaftlich schreiben schreibstil fachsprache fachwörter fachbegriffe umgangssprache"],
  ["shorten-text", "text", 78, "2026-12-26", "Shorten Text", "See what can be said in fewer words and where a specialist term fits.", "Text kürzen", "Sehen, was sich kürzer sagen lässt und wo ein Fachbegriff passt.", "shorten text kürzen kürzer concise wordy füllwörter fachbegriffe fachwörter einfügen ergänzen"],
  ["citation", "text", 81, "2026-12-23", "Citation Helper", "References in APA, Harvard and DIN ISO 690, also from BibTeX and RIS.", "Zitierhelfer", "Literaturangaben in APA, Harvard und DIN ISO 690, auch aus BibTeX und RIS.", "citation reference bibliography zitieren literaturverzeichnis quellen quellenangabe apa harvard din iso 690 bibtex ris hausarbeit"],
  ["format-check", "text", 79, "2026-12-24", "Check Formatting", "Check a paper against your guide and save a corrected Word file.", "Formatierung prüfen", "Eine Arbeit mit den Vorgaben vergleichen und eine korrigierte Word-Datei speichern.", "formatting format check guide word docx formatierung vorgaben"],
  ["latex-formula", "text", 80, "2026-12-23", "LaTeX Formulas", "Type a formula in LaTeX and take it along as a picture or for Word.", "LaTeX-Formeln", "Formel in LaTeX eintippen, sofort gesetzt sehen und als Bild oder für Word mitnehmen.", "latex tex formula equation math formel formeln gleichung mathe mathematik formeleditor equation editor chemistry chemie reaktionsgleichung mathml"],
  ["note-calculator", "calc", 84, "2026-12-22", "Note Calculator", "Write a note and get a result next to every line, with units, percent and dates.", "Notizrechner", "Schreib einen Zettel, daneben steht zu jeder Zeile das Ergebnis, mit Einheiten, Prozent und Datum.", "note calculator notizrechner notepad rechnen zettel soulver units budget taschenrechner calculator summe"],
  ["calculator", "calc", 90, "2026-12-28", "Calculator", "A calculator with brackets, powers, roots, angles and a history.", "Taschenrechner", "Rechnen mit Klammern, Potenzen, Wurzeln, Winkeln und Verlauf.", "calculator taschenrechner rechner rechnen scientific"],
  ["formula-collection", "calc", 81, "2026-12-28", "Formula Collection", "Formulas from physics, chemistry and biology: enter the values and read off the result.", "Formelsammlung", "Formeln aus Physik, Chemie und Biologie: Werte eingeben, Ergebnis ablesen.", "formula collection formelsammlung physik chemie biologie physics chemistry biology"],
  ["unit-check", "calc", 66, "2026-12-28", "Check Units", "See whether the right unit comes out of an equation.", "Einheiten prüfen", "Prüfen, ob bei einer Gleichung die richtige Einheit herauskommt.", "unit check dimensional analysis einheiten prüfen gleichung einheitenkontrolle dimension"],
  ["reaction-equation", "calc", 74, "2026-12-28", "Reaction Equations", "Check a chemical equation, balance it and work out the amounts.", "Reaktionsgleichung prüfen", "Chemische Gleichungen prüfen, ausgleichen und Mengen ausrechnen.", "reaction equation balance chemistry reaktionsgleichung ausgleichen chemie"],
  ["constants", "calc", 64, "2026-12-28", "Table of Constants", "Constants from physics and chemistry with units, ready to copy.", "Konstantentabelle", "Naturkonstanten aus Physik und Chemie mit Einheiten, zum Kopieren.", "constants konstanten naturkonstanten physical"],
  ["e-invoice", "files", 83, "2026-12-22", "Invoice Reader", "Read e-invoices and PDF invoices, check the sums and get a payment code.", "Rechnung lesen", "E-Rechnungen und PDF-Rechnungen auslesen, nachrechnen und per GiroCode bezahlen.", "e-invoice erechnung e-rechnung xrechnung zugferd factur-x invoice rechnung xml viewer girocode epc ubl cii peppol"],
  ["anonymize-text", "text", 85, "2026-12-22", "Anonymise Text", "Hide names, addresses and account details before you paste a text into an AI chat, then restore the answer.", "Text anonymisieren", "Namen, Adressen und Kontodaten verbergen, bevor ein Text in einen KI-Chat geht, und die Antwort zurückübersetzen.", "anonymize anonymise anonymisieren pseudonymisieren schwärzen redact privacy datenschutz dsgvo gdpr chatgpt claude ki ai prompt names namen mask placeholder"],
  ["draw-winners", "everyday", 84, "2026-12-22", "Draw Winners", "Draw names from a list, with reserves, a wheel and a proof that everyone can check.", "Gewinner auslosen", "Namen aus einer Liste ziehen, mit Nachrückern, Glücksrad und einem Nachweis, den alle prüfen können.", "random draw raffle giveaway winner picker names lottery auslosung verlosung gewinnspiel los lose wichteln zufall wheel spinner glücksrad"],
  ["random-teams", "everyday", 70, "2026-12-22", "Random Teams", "Split a list of people into fair random teams, by number or size.", "Teams auslosen", "Eine Liste von Personen zufällig und gleichmäßig in Teams aufteilen, nach Anzahl oder Größe.", "random team generator groups gruppen einteilen mannschaften klasse school schule split zufall"],
  ["random-number", "everyday", 76, "2026-12-22", "Random Numbers", "Draw one or many random numbers from any range, with or without repeats.", "Zufallszahlen", "Eine oder viele Zufallszahlen aus einem beliebigen Bereich ziehen, mit oder ohne Wiederholung.", "random number generator rng lotto zufallszahl zahl generator range bereich"],
  ["dice-roller", "everyday", 72, "2026-12-22", "Dice and Coin", "Roll any dice from d4 to d100 with sums like 2d6+1, or flip a coin.", "Würfel und Münze", "Würfel von W4 bis W100 werfen, auch Würfe wie 2W6+1, oder eine Münze werfen.", "dice roll roller d20 dnd rpg pen and paper würfeln w6 w20 rollenspiel coin flip münzwurf kopf zahl"],
  ["unzip", "files", 88, "2026-12-22", "Open ZIP", "Look into ZIP, TAR and GZ archives, take out single files and open them in the right tool.", "ZIP öffnen", "In ZIP-, TAR- und GZ-Archive hineinsehen, einzelne Dateien herausnehmen und im passenden Tool öffnen.", "unzip zip entpacken extract archive archiv tar gz tgz passwort password docx xlsx epub öffnen open"],
  ["zip-files", "files", 83, "2026-12-22", "Create ZIP", "Pack files and folders into a ZIP or TGZ archive, with a password if you like.", "ZIP erstellen", "Dateien und Ordner in ein ZIP- oder TGZ-Archiv packen, auf Wunsch mit Passwort.", "zip create packen komprimieren compress archive archiv tar gz tgz passwort password verschlüsseln encrypt ordner folder"],
  ["favicon-generator", "design", 82, "2026-12-22", "Favicon Generator", "Turn an image, SVG, letters or an emoji into every favicon a website needs, checked on light and dark tabs.", "Favicon erstellen", "Aus Bild, SVG, Buchstaben oder Emoji alle Favicons für eine Website machen, geprüft auf hellen und dunklen Tabs.", "favicon ico icon generator svg png apple touch icon manifest pwa website emoji next.js maskable"],
  ["app-icon", "design", 68, "2026-12-22", "App Icons", "Make icons for iOS, Android, macOS and Windows from one image, including ICNS and ICO.", "App-Icons", "Aus einem Bild Icons für iOS, Android, macOS und Windows machen, auch als ICNS und ICO.", "app icon icns ico ios android macos windows xcode play store 1024 launcher tauri electron"],
  ["css-gradient", "dev", 80, "2026-12-22", "CSS Gradient", "Build linear, radial and conic gradients, or paste one and keep editing it.", "CSS-Verlauf", "Lineare, runde und Kegel-Verläufe bauen oder einen vorhandenen einfügen und weiter bearbeiten.", "css gradient verlauf linear radial conic oklch tailwind background hintergrund"],
  ["css-shadow", "dev", 78, "2026-12-22", "CSS Shadow", "Make soft, layered box shadows and see them on your own colours.", "CSS-Schatten", "Weiche Schatten aus mehreren Ebenen bauen und auf den eigenen Farben ansehen.", "css box shadow box-shadow schatten tailwind layered elevation"],
  ["css-easing", "dev", 64, "2026-12-22", "CSS Easing", "Draw cubic-bezier curves or springs and watch them move.", "CSS-Bewegung", "Kurven für cubic-bezier zeichnen oder Federn einstellen und die Bewegung ansehen.", "css easing cubic bezier cubic-bezier spring feder linear() transition animation timing"],
  ["fluid-type", "dev", 66, "2026-12-22", "Fluid Type Scale", "Create font sizes with clamp() that grow with the screen and still pass the zoom check.", "Fließende Schriftgrößen", "Schriftgrößen mit clamp() erzeugen, die mit dem Bildschirm wachsen und trotzdem zoombar bleiben.", "css clamp fluid typography type scale schriftgröße responsive font size tailwind theme"],
  ["css-formatter", "dev", 74, "2026-12-22", "CSS Formatter", "Make CSS readable or as small as possible, including nested rules.", "CSS formatieren", "CSS lesbar machen oder so klein wie möglich, auch mit verschachtelten Regeln.", "css format formatter beautify minify verkleinern prettify formatieren style"],
  ["loan-calculator", "calc", 89, "2026-12-22", "Loan Calculator", "Work out payments, interest and remaining debt, with extra payments, a full schedule and a comparison.", "Kreditrechner", "Rate, Zinsen und Restschuld berechnen, mit Sondertilgung, vollständigem Tilgungsplan und Vergleich.", "loan mortgage kredit darlehen tilgung tilgungsplan rate zinsen restschuld sondertilgung baufinanzierung annuität amortization zinsbindung"],
  ["savings-calculator", "calc", 84, "2026-12-22", "Savings Calculator", "See how savings grow, or find the monthly amount, time or return a goal needs.", "Sparrechner", "Sehen, wie Erspartes wächst, oder Sparrate, Dauer und Rendite für ein Ziel finden.", "savings compound interest zinseszins sparplan etf rendite sparen anlegen investment goal sparziel fire"],
  ["inflation-calculator", "calc", 70, "2026-12-22", "Inflation Calculator", "Find out what money will still buy in some years.", "Inflationsrechner", "Herausfinden, was Geld in einigen Jahren noch wert ist.", "inflation kaufkraft purchasing power geldwert teuerung prices preise"],
  ["video-cut", "files", 87, "2026-12-22", "Cut Video", "Trim video and sound files on your device, without uploading and often without losing quality.", "Video schneiden", "Videos und Tondateien auf dem eigenen Gerät kürzen, ohne Hochladen und oft ohne Qualitätsverlust.", "video cut trim schneiden kürzen audio mp4 mov webm mkv clip whatsapp discord size mb"],
  ["video-convert", "files", 85, "2026-12-22", "Shrink Video", "Make a video smaller or fit it into 10, 16 or 25 MB for a chat or an e-mail.", "Video verkleinern", "Ein Video kleiner machen oder in 10, 16 oder 25 MB für Chat und E-Mail unterbringen.", "video convert compress umwandeln komprimieren verkleinern mp4 webm mov mkv whatsapp discord email 1080p 720p"],
  ["extract-audio", "files", 81, "2026-12-22", "Extract Audio", "Save the sound of a video, or a part of it, as MP3, M4A, WAV or OGG.", "Ton herausziehen", "Den Ton eines Videos oder einen Teil davon als MP3, M4A, WAV oder OGG speichern.", "audio extract mp3 wav m4a ogg flac ton herausziehen konvertieren convert sound musik podcast video to mp3"],
  ["video-to-gif", "files", 77, "2026-12-22", "Video to GIF", "Turn a short part of a video into an animated GIF.", "Video zu GIF", "Aus einem kurzen Ausschnitt eines Videos ein animiertes GIF machen.", "gif video animated animiert umwandeln meme screen recording bildschirmaufnahme"],
];

const UPDATED: Record<string, string> = { "json-formatter": "2026-12-16", "qr-code": "2026-12-08", "word-counter": "2026-12-23" };

export const TOOLS: Tool[] = RAW.map((r) => ({
  id: r[0],
  cat: r[1],
  pop: r[2],
  added: r[3],
  updated: UPDATED[r[0]],
  name: { en: r[4], de: r[6] },
  desc: { en: r[5], de: r[7] },
  keywords: r[8],
  local: true,
}));

export const catById = (id: CatId) => CATEGORIES.find((c) => c.id === id)!;
/** Accepts the slug of either language. */
export const catBySlug = (slug: string) => CATEGORIES.find((c) => c.id === categoryIdFromSlug(slug));
export const toolById = (id: string) => TOOLS.find((t) => t.id === id);
/** Tools that show up when they are needed (next step, a dropped file, a task, the search), not in the lists. */
const QUIET = new Set(["pdf-scan", "format-check", "shorten-text", "image-convert"]);
export const LISTED = TOOLS.filter((t) => !QUIET.has(t.id));
export const toolsInCat = (id: CatId) => LISTED.filter((t) => t.cat === id).sort((a, b) => b.pop - a.pop);

export const toolHref = (lang: Locale, t: Tool) => `/${lang}/${categorySlug(t.cat, lang)}/${toolSlug(t.id, lang)}`;
export const catHref = (lang: Locale, c: Category) => `/${lang}/${categorySlug(c.id, lang)}`;

export const popularTools = (n = 8) => [...LISTED].sort((a, b) => b.pop - a.pop).slice(0, n);

export const recentTools = (n = 5) =>
  [...LISTED]
    .map((t) => ({ t, date: t.updated && t.updated > t.added ? t.updated : t.added, isNew: !(t.updated && t.updated > t.added) }))
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, n);

export function relatedTools(t: Tool, n = 4) {
  const same = toolsInCat(t.cat).filter((x) => x.id !== t.id);
  return same.slice(0, n);
}

/** "Wörter" and "worter" are the same to someone typing quickly. */
export const fold = (x: string) => x.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const FILLER = new Set("in im zu zum zur als fur von vom nach aus auf der die das den dem ein eine einen mein meine meinen und oder mit ohne bis wie ich online kostenlos gratis machen berechnen ausrechnen a an the to of for from with and or into my how free make calculate".split(" "));
/** Common endings, so that "Farben" finds "Farbe" and "images" finds "image". */
export const stem = (x: string) => (x.length > 4 ? x.replace(/(?:en|er|es|e|n|s)$/, "") : x);

const termScore = (t: Tool, lang: Locale, term: string): number => {
  const name = fold(t.name[lang]), other = fold(t.name[lang === "en" ? "de" : "en"]);
  const words = fold(`${t.keywords} ${SEARCH_WORDS[t.id] ?? ""}`);
  if (name.startsWith(term)) return 10;
  if (name.includes(term)) return 6;
  if (other.includes(term)) return 4;
  // From the start of a word, otherwise "los" finds everything with "schlossen" in it.
  if (words.startsWith(term) || words.includes(` ${term}`)) return 3;
  const root = stem(term);
  if (root.length > 2 && (name.includes(root) || other.includes(root) || words.startsWith(root) || words.includes(` ${root}`))) return 2;
  return ` ${fold(t.desc[lang])} ${catById(t.cat).name.toLowerCase()}`.includes(` ${term}`) ? 1 : 0;
};
export const searchTerms = (q: string) => {
  const all = fold(q).split(/[\s,;:?!]+/).filter(Boolean);
  const real = all.filter((x) => !FILLER.has(x));
  return real.length ? real : all;
};

/** Lightweight search over both languages. Returns the tools that fit every word, best first. */
export function searchTools(q: string, lang: Locale, pool: Tool[] = TOOLS): Tool[] {
  if (!q.trim()) return pool;
  const terms = searchTerms(q);
  return pool
    .map((t) => ({ t, scores: terms.map((x) => termScore(t, lang, x)) }))
    .filter((x) => x.scores.every(Boolean))
    .map((x) => ({ t: x.t, score: x.scores.reduce((a, b) => a + b, 0) + x.t.pop / 100 }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.t);
}

/** When nothing fits every word: tools that fit at least one of them well. Shown as a guess, not as a hit. */
export function searchNear(q: string, lang: Locale, pool: Tool[] = TOOLS): Tool[] {
  const terms = searchTerms(q).filter((x) => x.length > 2);
  if (!terms.length || terms.length > 5) return [];
  return pool
    .map((t) => ({ t, score: terms.map((x) => termScore(t, lang, x)).filter((x) => x > 1).reduce((a, b) => a + b, 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.t.pop - a.t.pop)
    .slice(0, 4)
    .map((x) => x.t);
}

/* ---------- Apps ----------
 * The product concept merges the single tools into full apps with modes. Every tool page stays
 * as an entry point and opens its app in the matching mode. status: "platform" = runs on the
 * shared app platform (documents, history, share, tray), "classic" = still the single tool,
 * "planned" = new app, not built yet. */
export type AppStatus = "platform" | "classic" | "planned";
export type AppDef = { id: string; cat: CatId; name: L10n; status: AppStatus; entries: { tool: string; mode: string }[] };

const A = (id: string, cat: CatId, en: string, de: string, status: AppStatus, entries: [string, string][] = []): AppDef => ({
  id,
  cat,
  name: { en: `plumari ${en}`, de: `plumari ${de}` },
  status,
  entries: entries.map(([tool, mode]) => ({ tool, mode })),
});

export const APPS: AppDef[] = [
  A("json", "dev", "json", "json", "platform", [["json-formatter", "format"]]),
  A("encode", "dev", "encode", "kodieren", "platform", [["base64", "base64"], ["url-encode", "url"]]),
  A("ids", "dev", "ids", "ids", "platform", [["uuid", "make"]]),
  A("token", "dev", "token", "token", "platform", [["jwt-decoder", "decode"]]),
  A("regex", "dev", "regex", "regex", "platform", [["regex-tester", "test"]]),
  A("css", "dev", "css", "css", "platform", [["css-gradient", "gradient"], ["css-shadow", "shadow"], ["css-easing", "motion"], ["fluid-type", "type"], ["css-formatter", "format"]]),
  A("percent", "calc", "percent & prices", "prozente & preise", "platform", [["percentage", "percent"], ["vat", "vat"], ["grade-calculator", "grades"]]),
  A("units", "calc", "units", "einheiten", "platform", [["unit-converter", "convert"]]),
  A("date", "calc", "dates", "datum", "platform", [["date-diff", "diff"]]),
  A("notes-calc", "calc", "note calculator", "notizrechner", "platform", [["note-calculator", "note"]]),
  A("finance", "calc", "finance", "finanzen", "platform", [["loan-calculator", "loan"], ["savings-calculator", "save"], ["inflation-calculator", "inflation"]]),
  A("science", "calc", "science", "wissenschaft", "classic", [["calculator", "calculator"], ["formula-collection", "formulas"], ["unit-check", "units"], ["reaction-equation", "reaction"], ["constants", "constants"]]),
  A("convert", "files", "convert", "umwandeln", "platform", [["convert-files", "convert"]]),
  A("images", "files", "images", "bilder", "platform", [["image-compress", "compress"], ["image-convert", "convert"]]),
  A("pdf", "files", "pdf", "pdf", "platform", [["pdf-merge", "merge"], ["pdf-compress", "shrink"], ["pdf-scan", "scan"]]),
  A("table", "files", "tables", "tabellen", "platform", [["csv-json", "edit"], ["pdf-to-table", "pdf"], ["text-to-table", "text"]]),
  A("invoice", "files", "e-invoice", "e-rechnung", "platform", [["e-invoice", "read"]]),
  A("archive", "files", "archive", "archiv", "platform", [["unzip", "open"], ["zip-files", "pack"]]),
  A("media", "files", "media", "medien", "platform", [["video-cut", "cut"], ["video-convert", "convert"], ["extract-audio", "audio"], ["video-to-gif", "gif"]]),
  A("write", "text", "write", "schreiben", "platform", [["word-counter", "count"], ["academic-style", "academic"], ["shorten-text", "shorten"], ["citation", "cite"], ["latex-formula", "formula"], ["format-check", "format"]]),
  A("mask", "text", "anonymise", "anonymisieren", "platform", [["anonymize-text", "hide"]]),
  A("textshop", "text", "text shop", "textwerkstatt", "platform", [["case-converter", "case"]]),
  A("compare", "text", "compare", "vergleichen", "platform", [["diff-checker", "diff"]]),
  A("placeholder", "text", "placeholder", "platzhalter", "platform", [["lorem", "text"]]),
  A("color", "design", "color", "farbe", "platform", [["color-converter", "convert"], ["contrast-checker", "contrast"]]),
  A("vector", "design", "vector", "vektor", "platform", [["svg-optimizer", "optimize"]]),
  A("icon", "design", "icon", "icon", "platform", [["favicon-generator", "web"], ["app-icon", "app"]]),
  A("qr", "everyday", "qr", "qr", "platform", [["qr-code", "create"]]),
  A("password", "everyday", "password", "passwort", "platform", [["password", "chars"]]),
  A("time", "everyday", "time", "zeit", "platform", [["timezone", "zones"], ["study-timer", "focus"]]),
  A("random", "everyday", "random", "zufall", "platform", [["draw-winners", "draw"], ["random-teams", "teams"], ["random-number", "numbers"], ["dice-roller", "dice"]]),
];

export const appById = (id: string) => APPS.find((a) => a.id === id);
export function appForTool(toolId: string) {
  for (const a of APPS) {
    const e = a.entries.find((x) => x.tool === toolId);
    if (e) return { app: a, mode: e.mode };
  }
  return undefined;
}
/** Where an app opens: its first entry tool page. */
export function appHref(lang: Locale, a: AppDef) {
  const t = a.entries[0] && toolById(a.entries[0].tool);
  return t ? toolHref(lang, t) : `/${lang}`;
}
