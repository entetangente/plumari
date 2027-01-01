import type { L10n } from "@/lib/i18n";

/**
 * The short steps on each tool page. They are kept out of the catalog, because the catalog is
 * part of the code every page loads, and only the server needs these.
 */
export const TOOL_HOW: Record<string, L10n<string[]>> = {
  "json-formatter": {
    en: ["Paste or drop JSON into the input.", "The formatted result appears on the right as you type.", "Copy it or download it as a .json file."],
    de: ["JSON einfügen oder eine Datei ins Eingabefeld ziehen.", "Das formatierte Ergebnis erscheint rechts, während du tippst.", "Kopieren oder als .json-Datei herunterladen."],
  },
  base64: {
    en: ["Choose encode or decode.", "Type or paste your text.", "Copy the result."],
    de: ["Kodieren oder Dekodieren wählen.", "Text eingeben oder einfügen.", "Ergebnis kopieren."],
  },
  "url-encode": {
    en: ["Choose encode or decode.", "Paste a URL or a part of it.", "Copy the result."],
    de: ["Kodieren oder Dekodieren wählen.", "URL oder einen Teil davon einfügen.", "Ergebnis kopieren."],
  },
  uuid: {
    en: ["Pick the version and how many you need.", "Press Generate.", "Copy all or download them as a text file."],
    de: ["Version und Anzahl wählen.", "Auf Erzeugen drücken.", "Alle kopieren oder als Textdatei laden."],
  },
  "jwt-decoder": {
    en: ["Paste a token.", "Header and payload are decoded right away.", "Expiry dates are shown in your local time."],
    de: ["Token einfügen.", "Header und Payload werden sofort dekodiert.", "Ablaufdaten erscheinen in deiner Ortszeit."],
  },
  "regex-tester": {
    en: ["Enter a pattern and flags.", "Paste the text to search.", "Matches and groups update live."],
    de: ["Muster und Flags eingeben.", "Den zu durchsuchenden Text einfügen.", "Treffer und Gruppen aktualisieren sich live."],
  },
  percentage: {
    en: ["Pick the question you want answered.", "Fill in the two numbers.", "The result and the formula appear immediately."],
    de: ["Die passende Frage wählen.", "Die beiden Zahlen eintragen.", "Ergebnis und Formel erscheinen sofort."],
  },
  "unit-converter": {
    en: ["Pick a quantity.", "Enter a value and choose the units.", "All other units are listed below."],
    de: ["Größe wählen.", "Wert eingeben und Einheiten wählen.", "Alle anderen Einheiten stehen darunter."],
  },
  "date-diff": {
    en: ["Choose a start and an end date.", "Read days, weeks and working days."],
    de: ["Start- und Enddatum wählen.", "Tage, Wochen und Arbeitstage ablesen."],
  },
  vat: {
    en: ["Say whether your amount is net or gross.", "Pick or type the rate.", "Net, VAT and gross are shown together."],
    de: ["Angeben, ob der Betrag netto oder brutto ist.", "Satz wählen oder eingeben.", "Netto, Steuer und Brutto stehen nebeneinander."],
  },
  "image-compress": {
    en: ["Drop one or more images.", "Choose Discord, WhatsApp or another place, or set quality and width yourself.", "Download each file or all of them."],
    de: ["Ein oder mehrere Bilder ablegen.", "Discord, WhatsApp oder ein anderes Ziel wählen oder Qualität und Breite selbst einstellen.", "Einzeln oder alle herunterladen."],
  },
  "convert-files": {
    en: ["Drop your files, also mixed.", "Choose the new format for each kind.", "Convert and save one by one or as a ZIP."],
    de: ["Dateien ablegen, auch gemischt.", "Für jede Art das neue Format wählen.", "Umwandeln und einzeln oder als ZIP speichern."],
  },
  "image-convert": {
    en: ["Drop images.", "Choose the target format.", "Download the converted files."],
    de: ["Bilder ablegen.", "Zielformat wählen.", "Umgewandelte Dateien herunterladen."],
  },
  "pdf-merge": {
    en: ["Add your PDFs.", "Put them in the right order.", "Merge and download."],
    de: ["PDFs hinzufügen.", "In die richtige Reihenfolge bringen.", "Zusammenfügen und herunterladen."],
  },
  "pdf-to-table": {
    en: ["Drop a PDF.", "Compare the table with the original and correct it.", "Save it as Word, Excel or CSV."],
    de: ["PDF ablegen.", "Tabelle mit dem Original vergleichen und korrigieren.", "Als Word, Excel oder CSV speichern."],
  },
  "text-to-table": {
    en: ["Paste your text.", "Check the table and change what does not fit.", "Save it as Word, Excel or CSV."],
    de: ["Text einfügen.", "Tabelle prüfen und ändern, was nicht passt.", "Als Word, Excel oder CSV speichern."],
  },
  "pdf-scan": {
    en: ["Drop a photo of paper or a scanned PDF.", "Check the corners and the text.", "Copy the text or save a searchable PDF."],
    de: ["Foto von Papier oder eingescanntes PDF ablegen.", "Ecken und Text prüfen.", "Text kopieren oder als durchsuchbares PDF speichern."],
  },
  "pdf-compress": {
    en: ["Drop your PDF.", "Choose how small, or set a limit in MB.", "Download the smaller PDF."],
    de: ["PDF ablegen.", "Wählen, wie klein, oder eine Grenze in MB angeben.", "Kleineres PDF herunterladen."],
  },
  "grade-calculator": {
    en: ["Enter grades and ECTS, leave open modules without a grade.", "Read your average, exact and as it appears on the certificate.", "Enter the grade you aim for and see what you still need."],
    de: ["Noten und ECTS eintragen, offene Module ohne Note lassen.", "Schnitt ablesen, genau und wie er auf dem Zeugnis steht.", "Wunschnote eintragen und sehen, was du noch brauchst."],
  },
  "study-timer": {
    en: ["Start the first round.", "Take the break when plumari rings. It starts by itself.", "Come back and start the next round."],
    de: ["Die erste Runde starten.", "Pause machen, wenn plumari klingelt. Sie beginnt von selbst.", "Zurückkommen und die nächste Runde starten."],
  },
  citation: {
    en: ["Add sources by hand, or paste BibTeX or RIS.", "Choose the style and the language of your paper.", "Copy the short reference into your text and the list to the end."],
    de: ["Quellen eintragen oder BibTeX oder RIS einfügen.", "Stil und Sprache deiner Arbeit wählen.", "Kurzbeleg in den Text und das Verzeichnis ans Ende kopieren."],
  },
  "format-check": {
    en: ["Drop your Word file or PDF.", "Paste what your guide says, or start with common rules.", "See what fits, and save a corrected copy."],
    de: ["Word-Datei oder PDF ablegen.", "Einfügen, was im Leitfaden steht, oder mit üblichen Vorgaben anfangen.", "Sehen, was passt, und eine korrigierte Kopie speichern."],
  },
  "latex-formula": {
    en: ["Type the formula in LaTeX, or start from an example.", "See it set as you type.", "Copy it as a picture, for Word, or put it into your text."],
    de: ["Formel in LaTeX eintippen oder mit einem Beispiel anfangen.", "Beim Tippen sehen, wie sie gesetzt aussieht.", "Als Bild oder für Word kopieren oder in deinen Text übernehmen."],
  },
  "csv-json": {
    en: ["Paste a table or drop an Excel or CSV file.", "Edit, sort and filter it, or remove duplicates under Clean up.", "Save it as Excel or CSV, or convert it, for example to JSON."],
    de: ["Tabelle einfügen oder Excel- oder CSV-Datei ablegen.", "Bearbeiten, sortieren und filtern oder unter „Aufräumen“ Doppeltes entfernen.", "Als Excel oder CSV speichern oder umwandeln, zum Beispiel in JSON."],
  },
  "academic-style": {
    en: ["Paste your text.", "Read the verdict and look through the marked places.", "Click a word in the list to go to it, and correct it right in the text."],
    de: ["Text einfügen.", "Urteil lesen und die markierten Stellen durchgehen.", "Ein Wort in der Liste anklicken und die Stelle direkt im Text verbessern."],
  },
  "shorten-text": {
    en: ["Paste your text.", "Go through the suggestions and take what fits.", "Read it again and copy the text."],
    de: ["Text einfügen.", "Vorschläge durchgehen und übernehmen, was passt.", "Noch einmal lesen und den Text kopieren."],
  },
  "word-counter": {
    en: ["Type or paste your text.", "All counts update as you write."],
    de: ["Text eingeben oder einfügen.", "Alle Werte aktualisieren sich beim Schreiben."],
  },
  "case-converter": {
    en: ["Paste your text.", "Choose the steps, for example remove duplicates, sort or change case.", "Copy the result."],
    de: ["Text einfügen.", "Schritte wählen, zum Beispiel Doppeltes entfernen, sortieren oder Schreibweise ändern.", "Ergebnis kopieren."],
  },
  "diff-checker": {
    en: ["Paste the original on the left.", "Paste the changed version on the right.", "Added and removed lines are marked below."],
    de: ["Original links einfügen.", "Geänderte Fassung rechts einfügen.", "Hinzugefügte und entfernte Zeilen stehen darunter."],
  },
  lorem: {
    en: ["Choose paragraphs, sentences or words.", "Set the amount.", "Copy the text."],
    de: ["Absätze, Sätze oder Wörter wählen.", "Menge festlegen.", "Text kopieren."],
  },
  "color-converter": {
    en: ["Pick a colour or type any format.", "All other formats update instantly.", "Click a value to copy it."],
    de: ["Farbe wählen oder in einem Format eingeben.", "Alle anderen Formate aktualisieren sich sofort.", "Auf einen Wert klicken, um ihn zu kopieren."],
  },
  "contrast-checker": {
    en: ["Choose a text and a background colour.", "Read the ratio and the WCAG results.", "The preview shows both sizes of text."],
    de: ["Text- und Hintergrundfarbe wählen.", "Verhältnis und WCAG-Ergebnis ablesen.", "Die Vorschau zeigt beide Textgrößen."],
  },
  "svg-optimizer": {
    en: ["Paste SVG code or drop a file.", "Choose what to remove.", "Compare the preview, then copy or download."],
    de: ["SVG-Code einfügen oder Datei ablegen.", "Wählen, was entfernt wird.", "Vorschau vergleichen, dann kopieren oder laden."],
  },
  "qr-code": {
    en: ["Choose what the code should contain.", "Fill in the fields.", "Download as PNG or SVG."],
    de: ["Inhalt des Codes wählen.", "Felder ausfüllen.", "Als PNG oder SVG herunterladen."],
  },
  password: {
    en: ["Set the length and character types.", "A new password is created instantly.", "Copy it."],
    de: ["Länge und Zeichenarten festlegen.", "Ein neues Passwort entsteht sofort.", "Kopieren."],
  },
  timezone: {
    en: ["Pick a date and time.", "Add the cities you need.", "Read the local time for each."],
    de: ["Datum und Uhrzeit wählen.", "Benötigte Städte hinzufügen.", "Ortszeit für jede ablesen."],
  },
  "note-calculator": {
    en: ["Write one item or calculation per line, words are fine.", "Results appear on the right, names like “Rent: 1240” can be reused below.", "Type sum for a subtotal, or export the note as table or PDF."],
    de: ["Pro Zeile einen Posten oder eine Rechnung schreiben, Wörter stören nicht.", "Die Ergebnisse stehen rechts, Namen wie „Miete: 1240“ gelten in späteren Zeilen weiter.", "Mit Summe eine Zwischensumme ziehen oder den Zettel als Tabelle oder PDF speichern."],
  },
  "e-invoice": {
    en: ["Drop XML or PDF invoices, several at once if you like.", "Read the invoice and see which sums and details do not add up.", "Scan the payment code, or save a readable PDF or a table for your bookkeeping."],
    de: ["XML- oder PDF-Rechnungen ablegen, auch mehrere auf einmal.", "Rechnung lesen und sehen, ob Summen und Angaben stimmen.", "Zahlungscode scannen oder als lesbares PDF oder Tabelle für die Buchhaltung speichern."],
  },
  "anonymize-text": {
    en: ["Paste your text, personal details turn into placeholders.", "Read it once, hide what was missed and copy the safe version.", "Paste the answer in step 2 to get the real details back."],
    de: ["Text einfügen, persönliche Angaben werden zu Platzhaltern.", "Einmal durchlesen, Übersehenes verbergen und die sichere Fassung kopieren.", "Die Antwort in Schritt 2 einfügen, dann stehen die echten Angaben wieder drin."],
  },
  "draw-winners": {
    en: ["Paste the names, one per line.", "Choose winners and reserves and draw.", "For raffles, publish the code first and let the participants name a word."],
    de: ["Namen einfügen, einer pro Zeile.", "Gewinne und Nachrücker wählen und auslosen.", "Bei Verlosungen zuerst den Code veröffentlichen und ein Wort nennen lassen."],
  },
  "random-teams": {
    en: ["Paste the names, one per line.", "Choose the number of teams or people per team.", "Copy the teams or save them as a file."],
    de: ["Namen einfügen, einer pro Zeile.", "Anzahl der Teams oder Personen pro Team wählen.", "Teams kopieren oder als Datei speichern."],
  },
  "random-number": {
    en: ["Enter the range.", "Choose how many numbers you need.", "Draw and copy the result."],
    de: ["Bereich eingeben.", "Anzahl der Zahlen wählen.", "Ziehen und Ergebnis kopieren."],
  },
  "dice-roller": {
    en: ["Choose a die or type a roll such as 2d6+1.", "Roll the dice.", "See the total, each die and earlier rolls."],
    de: ["Würfel wählen oder einen Wurf wie 2W6+1 eintippen.", "Würfeln.", "Summe, einzelne Würfel und frühere Würfe ansehen."],
  },
  unzip: {
    en: ["Drop the archive.", "Click a file to look at it, download it or carry on in another tool.", "Change the contents and save the archive again if you like."],
    de: ["Archiv ablegen.", "Datei anklicken, ansehen, herunterladen oder in einem anderen Tool weitermachen.", "Auf Wunsch den Inhalt ändern und das Archiv neu speichern."],
  },
  "zip-files": {
    en: ["Drop files or folders.", "Choose a name and, if you like, a password.", "Download the archive."],
    de: ["Dateien oder Ordner ablegen.", "Namen und auf Wunsch ein Passwort wählen.", "Archiv herunterladen."],
  },
  "favicon-generator": {
    en: ["Choose an image or type letters.", "Adjust background and margin until it reads well at 16 pixels.", "Download the ZIP and paste the lines into your page."],
    de: ["Bild auswählen oder Buchstaben eintippen.", "Hintergrund und Rand anpassen, bis es auch bei 16 Pixeln gut lesbar ist.", "ZIP laden und die Zeilen in die Seite einfügen."],
  },
  "app-icon": {
    en: ["Choose an image or type letters.", "Set background and margin.", "Download all formats as a ZIP."],
    de: ["Bild auswählen oder Buchstaben eintippen.", "Hintergrund und Rand einstellen.", "Alle Formate als ZIP laden."],
  },
  "css-gradient": {
    en: ["Choose the colours and drag them into place.", "Set the direction and how colours blend.", "Copy the CSS or the Tailwind class."],
    de: ["Farben wählen und an ihren Platz ziehen.", "Richtung und Mischung einstellen.", "CSS oder Tailwind-Klasse kopieren."],
  },
  "css-shadow": {
    en: ["Set height and strength.", "Fine-tune single layers if needed.", "Copy the CSS or the Tailwind class."],
    de: ["Höhe und Stärke einstellen.", "Bei Bedarf einzelne Ebenen anpassen.", "CSS oder Tailwind-Klasse kopieren."],
  },
  "css-easing": {
    en: ["Drag the two handles or switch to a spring.", "Set the duration and play it.", "Copy the transition."],
    de: ["Die zwei Griffe ziehen oder zur Feder wechseln.", "Dauer einstellen und abspielen.", "Transition kopieren."],
  },
  "fluid-type": {
    en: ["Enter screen widths and the body text size.", "Choose how far the sizes are apart.", "Copy the variables."],
    de: ["Bildschirmbreiten und Größe des Fließtexts eingeben.", "Abstand der Stufen wählen.", "Variablen kopieren."],
  },
  "css-formatter": {
    en: ["Paste CSS or open a file.", "Choose readable or minified.", "Copy or download the result."],
    de: ["CSS einfügen oder Datei öffnen.", "Lesbar oder verkleinert wählen.", "Ergebnis kopieren oder herunterladen."],
  },
  calculator: {
    en: ["Type a calculation or use the keys.", "The result appears as you type. Enter keeps it in the history.", "A click in the history brings a calculation back."],
    de: ["Rechnung eintippen oder die Tasten benutzen.", "Das Ergebnis erscheint beim Tippen. Enter legt es in den Verlauf.", "Ein Klick im Verlauf holt eine Rechnung zurück."],
  },
  "formula-collection": {
    en: ["Pick a formula or search for it.", "Choose what you are looking for.", "Fill in the values and their units, the result appears below."],
    de: ["Formel wählen oder suchen.", "Festlegen, was gesucht ist.", "Werte und Einheiten eintragen, das Ergebnis steht darunter."],
  },
  "unit-check": {
    en: ["Type an equation, for example F = m·a.", "plumari gives each letter its usual unit. Change it if you mean something else.", "You see whether both sides have the same unit, and what is missing if not."],
    de: ["Gleichung eintippen, zum Beispiel F = m·a.", "plumari gibt jedem Buchstaben seine übliche Einheit. Ändere sie, wenn du etwas anderes meinst.", "Du siehst, ob beide Seiten dieselbe Einheit haben und was sonst fehlt."],
  },
  "reaction-equation": {
    en: ["Type an equation, for example Fe + O2 -> Fe2O3.", "plumari counts atoms and charge on both sides.", "If it is not balanced, you see the right numbers and can use them."],
    de: ["Gleichung eintippen, zum Beispiel Fe + O2 -> Fe2O3.", "plumari zählt Atome und Ladung auf beiden Seiten.", "Ist sie nicht ausgeglichen, siehst du die richtigen Zahlen und kannst sie übernehmen."],
  },
  constants: {
    en: ["Search for a constant or scroll through the groups.", "Copy its value with one click."],
    de: ["Konstante suchen oder in den Gruppen nachsehen.", "Den Wert mit einem Klick kopieren."],
  },
  "loan-calculator": {
    en: ["Enter the amount and interest rate.", "Give the payment, repayment or term, whichever you know.", "Add extra payments and compare two versions."],
    de: ["Kreditsumme und Zins eingeben.", "Rate, Tilgung oder Laufzeit angeben, je nachdem, was du kennst.", "Sondertilgungen ergänzen und zwei Varianten vergleichen."],
  },
  "savings-calculator": {
    en: ["Choose what you are looking for.", "Enter the other values.", "Add inflation and tax for a realistic picture."],
    de: ["Auswählen, was gesucht ist.", "Die übrigen Werte eingeben.", "Für ein realistisches Bild Inflation und Steuer ergänzen."],
  },
  "inflation-calculator": {
    en: ["Enter an amount and a yearly rate.", "Choose the number of years.", "See what is left and how much you would need."],
    de: ["Betrag und jährliche Inflation eingeben.", "Anzahl der Jahre wählen.", "Sehen, was übrig bleibt und wie viel nötig wäre."],
  },
  "video-cut": {
    en: ["Drop the file.", "Drag the two handles to the part you want.", "Cut and download, on request below a size limit."],
    de: ["Datei ablegen.", "Die zwei Griffe an den gewünschten Ausschnitt ziehen.", "Schneiden und laden, auf Wunsch unter einer Größengrenze."],
  },
  "video-convert": {
    en: ["Drop the video.", "Choose format, picture height or a size limit.", "Convert and download."],
    de: ["Video ablegen.", "Format, Bildhöhe oder eine Größengrenze wählen.", "Umwandeln und herunterladen."],
  },
  "extract-audio": {
    en: ["Drop a video or sound file.", "Choose the format and, if you like, only a part.", "Save the sound."],
    de: ["Video oder Tondatei ablegen.", "Format und auf Wunsch nur einen Teil wählen.", "Ton speichern."],
  },
  "video-to-gif": {
    en: ["Drop the video and choose the part.", "Set width and frames per second.", "Make the GIF and download it."],
    de: ["Video ablegen und Ausschnitt wählen.", "Breite und Bilder pro Sekunde einstellen.", "GIF erstellen und herunterladen."],
  },
};
