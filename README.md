<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="112" alt="Der Vogel von plumari">
</p>

<h1 align="center">plumari</h1>

<p align="center">
  61 kleine Werkzeuge in einer App für Mac, Windows und Linux (experimentell).<br>
  Ohne Konto, ohne Hochladen, deine Daten bleiben bei dir.
</p>

<p align="center">
  <i>Small tools. Big possibilities.</i><br>
  61 small tools in one app for Mac, Windows and Linux (experimental). No account, no uploads, your data stays with you. <a href="README.en.md">Read this in English</a>
</p>

<p align="center">
  <b>Herunterladen:</b>
  <a href="../../releases/latest"><b>Mac</b></a> ·
  <a href="https://apps.microsoft.com/detail/9NGB3RSL7SRW?hl=de&amp;gl=DE"><b>Windows (Microsoft Store)</b></a> ·
  <a href="../../releases/latest"><b>Windows (Installer)</b></a> ·
  <a href="../../releases/tag/v0.9.0-linux-experimental"><b>Linux (experimentell)</b></a>
</p>

<p align="center">
  <a href="https://apps.microsoft.com/detail/9NGB3RSL7SRW?hl=de&amp;gl=DE"><img src="https://get.microsoft.com/images/de%20dark.svg" width="200" alt="plumari im Microsoft Store herunterladen"></a>
</p>

<p align="center">
  <a href="README.en.md"><b>English</b></a> ·
  <a href="docs/ENTWICKLUNG.md">Selbst bauen</a>
</p>

<p align="center">
  <img src="docs/start-animation.gif" width="720" alt="Beim Start schlüpft der Vogel aus einem Ei und öffnet die App in sechs Farben">
</p>

## Was hast du?

Mit dieser Frage beginnt plumari. Du tippst etwas ein, fügst es ein oder ziehst eine Datei hinein, und plumari schlägt das passende Werkzeug vor. Bei `350 °F` steht die Umrechnung sofort da, bei einer Tabelle, einem Link oder einem PDF kommen die Werkzeuge, die damit etwas anfangen können.

Das geht auch direkt im Finder auf dem Mac und, mit dem Windows-Installer, im Explorer: Rechtsklick auf eine oder mehrere Dateien, dann „Mit plumari öffnen“. In Windows 11 steht der Eintrag unter „Weitere Optionen anzeigen“, auf manchen Macs unter „Dienste“.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/start-dunkel.png">
  <img src="docs/start-hell.png" alt="Startseite von plumari mit Eingabefeld, den Bereichen Studium, Büro und Zuhause, dem Wissenschaftsmodus und den sechs Werkzeuggruppen">
</picture>

## Studium, Büro und Zuhause

Du weißt, was du erledigen willst, aber nicht, womit? Unter dem Eingabefeld stehen drei Bereiche mit fertigen Aufgaben, vom Notenschnitt mit ECTS bis zum WLAN-Code für Gäste. Ein Klick öffnet gleich das richtige Werkzeug.

![Der Bereich Studium mit Aufgaben für Vorlesung, Hausarbeit, Prüfungen und Gruppenarbeit](docs/studium.png)

## Schnellsuche

`Alt + Umschalt + Leertaste` (auf dem Mac `⌥ ⇧ Leertaste`) öffnet ein kleines Fenster über jedem Programm. Es erkennt, was gerade in der Zwischenablage liegt. Die Zwischenablage wird nur in diesem Moment gelesen, nie im Hintergrund. Rechnungen wie `19 % von 250` beantwortet es sofort. Werkzeuge und einzelne Funktionen findet es auch mit Tippfehlern oder in ganzen Sätzen, etwa `pdf kompremieren` oder `heic in jpg`. Kann plumari etwas nicht, sagt es das. Auch Dateien kannst du hineinziehen, sie öffnen sich dann im passenden Werkzeug. Das Tastenkürzel lässt sich in den Einstellungen ändern.

<p align="center">
  <img src="docs/schnellsuche.png" width="640" alt="Schnellsuche: Bei wlan erscheint die Aufgabe WLAN für Gäste als QR-Code">
</p>

## Rechnungen und Tabellen aus PDFs

Zieh eine Rechnung hinein, und plumari liest Verkäufer, Betrag, Datum und IBAN aus. Es rechnet die Summen nach und macht aus den Angaben einen QR-Code für die Überweisung. Vergleiche die Werte bitte mit dem Original, es steht direkt daneben.

![Eine Beispielrechnung mit ausgelesenen Werten, Prüfung und QR-Code zum Bezahlen](docs/rechnung.png)

„PDF zu Tabelle“ holt Tabellen aus einem PDF. Du kannst jede Zelle ändern und das Ergebnis für Excel oder Word speichern.

![Links das PDF mit einer Messreihe, rechts dieselben Werte als Tabelle](docs/tabelle.png)

## Scannen und Text lesen

Leg ein Foto von einem Brief, einer Buchseite oder einem Aushang ab. plumari zieht das Blatt gerade, liest den gedruckten Text und macht daraus ein PDF, das du durchsuchen kannst. Auch Tabellen und Rechnungen liest es aus Fotos. Das passiert auf deinem Gerät, das Foto wird nirgends hochgeladen. Handschrift erkennt plumari nicht zuverlässig.

![Links das schräge Foto eines Aushangs, rechts die gerade Seite mit erkanntem Text](docs/scan.png)

## Text zu Tabelle

Füge Text ein, zum Beispiel einen Kontoauszug, eine Liste oder ein Formular. plumari teilt ihn in Spalten auf, und du speicherst die Tabelle für Word, Excel oder CSV.

![Links eingefügter Text, daneben die fertige Tabelle mit Datum, Bezeichnung und Betrag](docs/text-tabelle.png)

## Dateien umwandeln

Leg Ton, Videos, Bilder, Dokumente oder Tabellen ab, auch mehrere auf einmal, und wähl das Format, das du brauchst. Zum Beispiel MP3 zu WAV, HEIC zu JPG, Word zu PDF oder Excel zu CSV. Alles passiert auf deinem Gerät. Dokumente bekommen dabei ein einfaches Layout, Spalten und Kopfzeilen werden nicht übernommen.

## Wissenschaftsmodus

Der Wissenschaftsmodus ist nach Fächern sortiert: Physik, Chemie, Biologie und Allgemein.

![Die Formelsammlung in Physik mit der Formel für das Fadenpendel und dem ausgerechneten Ergebnis](docs/faecher.png)

- **Formeln:** Du trägst ein, was du weißt, und plumari rechnet den fehlenden Wert aus.
- **Einheiten prüfen:** plumari zeigt, ob bei einer Gleichung die richtige Einheit herauskommt. Ein fehlender Zahlenfaktor wie ½ fällt dabei nicht auf.
- **Reaktionsgleichungen:** plumari zählt Atome und Ladung, gleicht die Gleichung auf Wunsch aus und rechnet die Mengen aus. Ob die Reaktion wirklich abläuft, kann es nicht sagen.
- **Allgemein:** Taschenrechner, Einheiten umrechnen und eine Tabelle mit Naturkonstanten.

### Arbeiten schreiben und prüfen

Auch für Hausarbeiten, Protokolle und Abschlussarbeiten ist hier Platz. Deine Arbeit steht in der Mitte, daneben siehst du auf einen Blick, was vor der Abgabe noch offen ist. Du schreibst direkt dort oder ziehst eine Word-Datei oder ein PDF hinein.

![Eine Arbeit im Wissenschaftsmodus, daneben die Liste mit eigenen Regeln, Stil, Kürzen, Formatierung und Quellen](docs/wissenschaft.png)

- **Alles korrigieren:** Ein Klick behebt auf einmal, was eindeutig ist. Du siehst jede Änderung und kannst alles rückgängig machen. Bei Word-Dateien kannst du eine korrigierte Kopie speichern, dein Original bleibt, wie es ist.
- **Eigene Regeln:** Leg selbst fest, worauf plumari im Text achten soll. Du schreibst die Regel als Satz, zum Beispiel „k muss als Gleichgewichtskonstante erklärt sein“.
- **Stil:** plumari markiert Umgangssprache, ungenaue Wörter und Stellen, an denen ein Beleg fehlt. Das sind Hinweise, keine Bewertung.
- **Kürzen:** plumari zeigt, was sich kürzer sagen lässt und wo ein Fachbegriff passt. Die Vorschläge kommen aus Wortlisten, lies den Text danach also noch einmal durch.
- **Quellen:** Sammle deine Quellen und lass daraus das Literaturverzeichnis erstellen.
- **LaTeX-Formeln:** Tipp eine Formel ein und sieh sie sofort gesetzt. Du kannst sie als Bild kopieren oder so für Word speichern, dass sie dort bearbeitbar bleibt.

![Eine Formel in LaTeX und daneben die gesetzte Formel](docs/formel.png)

## Text schreiben

Das alles geht auch ohne Wissenschaftsmodus, mit jedem Text: In „Text schreiben“ haben Quellen und Formeln eigene Reiter. Unter „Prüfen“ findest du Lesbarkeit, Stil, eigene Regeln, Kürzen und Formatierung.

![Eine Nachricht an die Nachbarn, daneben Vorschläge, was sich kürzer sagen lässt](docs/schreiben.png)

## Formatierung prüfen

Füg die Vorgaben deiner Hochschule ein, zum Beispiel Schrift, Zeilenabstand und Seitenränder, oder lade den Leitfaden als PDF. plumari liest daraus die Regeln und zeigt dir, was in deiner Word-Datei oder deinem PDF nicht passt. Bei Word-Dateien kann es Schrift, Abstände und Ähnliches auch anpassen und als Kopie speichern, dein Original bleibt unverändert. Sieh dir die Kopie vor dem Abgeben bitte noch einmal selbst an.

Du kannst Regeln für Word-Dateien auch in eigenen Worten schreiben, zum Beispiel „Formeln müssen zentriert sein“. Unter jeder Regel steht, was plumari genau prüft.

![Ein Protokoll, das gegen drei selbst geschriebene Regeln für Formeln und Abbildungen geprüft wird](docs/formatierung.png)

**Auf Wunsch mit KI, nur auf deinem Gerät:** Einfache Regeln versteht plumari ohne KI. Formulierst du sie frei, zum Beispiel „Auf Tabellen muss im Text hingewiesen werden“, kann eine KI sie lesen.

- **Dein Text bleibt bei dir.** Die KI läuft auf deinem Computer, auch ohne Internet. Regeln, Texte und Dateien werden nirgendwohin geschickt.
- **Internet braucht nur der Download.** Er beginnt erst, wenn du auf „Laden“ klickst: einmal etwa 4,2 GB von Hugging Face und GitHub. Wie bei jedem Download sehen sie dabei deine IP-Adresse.
- **Die KI liest nur die Regel.** Deine Datei prüft plumari selbst, mit festen Regeln. Die KI schreibt nichts für dich und bewertet nichts.
- **Du siehst, was geprüft wird.** Unter jeder Regel steht, ob die KI sie gelesen hat und was plumari daraus macht. Ist es nicht das, was du meinst, ändere den Satz.
- **Was nicht geht, steht dabei.** Ob ein Text sachlich ist oder eine Begründung überzeugt, kann plumari nicht prüfen. Dann nennt es den Grund, damit du selbst nachsiehst.

Dein Computer braucht 16 GB Arbeitsspeicher. Etwa 4 GB davon nutzt die KI, während sie liest, danach beendet sie sich von selbst. In den Einstellungen kannst du sie wieder löschen. Ohne sie funktioniert alles andere wie gewohnt. Unter Windows haben wir die KI noch nicht ausprobiert.

Verwendet werden [Gemma 4](https://huggingface.co/unsloth/gemma-4-E4B-it-qat-GGUF) von Google und [llama.cpp](https://github.com/ggml-org/llama.cpp).

## Die Werkzeuge

| | |
|---|---|
| **Dateien** | Bilder verkleinern und umwandeln, PDFs zusammenfügen und verkleinern, Fotos scannen und Text lesen, Tabellen aus PDFs holen, Text in Tabellen verwandeln, Rechnungen lesen, ZIP öffnen und erstellen, Videos schneiden, umwandeln und als GIF speichern, Ton herausziehen, Tabellen bearbeiten und umwandeln, Dateien in andere Formate umwandeln |
| **Rechnen** | Taschenrechner, Formelsammlung, Einheiten prüfen, Reaktionsgleichungen, Konstanten, Prozent, Einheiten, Datumsdifferenz, Mehrwertsteuer, Notizrechner, Kredit, Sparen, Inflation, Notenrechner |
| **Text** | Text schreiben und prüfen, Formatierung nach Vorgaben prüfen, Text aufräumen, Texte vergleichen, Text anonymisieren, Quellen zitieren, LaTeX-Formeln, wissenschaftlichen Stil prüfen, Text kürzen, Lorem Ipsum |
| **Gestalten** | Farben umrechnen, Kontrast prüfen, SVG optimieren, Favicon und App-Icons erstellen |
| **Entwickeln** | JSON, Base64, URL, UUID, JWT, Regex, CSS-Verlauf, CSS-Schatten, CSS-Bewegung, fließende Schriftgrößen, CSS formatieren |
| **Alltag** | QR-Codes, Passwörter, Zeitzonen, Lerntimer, Gewinner und Teams auslosen, Zufallszahlen, Würfel und Münze |

## Wie plumari entstanden ist

Für fast jede Aufgabe rund um Dateien brauchte ich bisher eine eigene Webseite. Viele davon sind kostenpflichtig, manche wirken unseriös, und die wenigen guten sind beim nächsten Mal schwer wiederzufinden. Daraus entstand die Idee zu plumari: eine App, die diese Werkzeuge an einem Ort vereint und Dateien ausschließlich auf dem eigenen Gerät verarbeitet.

plumari wurde mit Unterstützung von KI entwickelt, konkret mit Claude von Anthropic. Ich studiere IT, hätte die App ohne diese Unterstützung aber nicht in so kurzer Zeit umsetzen können. Das möchte ich offen sagen.

Ich sehe KI als ein weiteres Werkzeug, das die Zukunft vermutlich entscheidend prägen wird. Ihr Nutzen hängt davon ab, wer sie einsetzt und zu welchem Zweck. Mit ihr lassen sich massenhaft beliebige Inhalte erzeugen, aber auch Anwendungen, die im Alltag wirklich helfen. Riskant wird es dort, wo das nötige Fachwissen fehlt und Ergebnisse ungeprüft übernommen werden.

Verantwortungsvoll und mit Augenmaß eingesetzt, eröffnet KI enorme Möglichkeiten. plumari soll ein Beispiel dafür sein.

## Woher der Name kommt

*Pluma* ist das lateinische Wort für Feder. Davon abgeleitet sind die *plumarii*: So hießen im alten Rom Kunststicker, und das Wort steht auch für Stoffe mit Federmuster. Viele kleine Stiche ergeben ein großes Bild, und so ist auch plumari gedacht: Jedes Werkzeug ist klein und kann eine Sache gut, zusammen decken sie viel ab. plumari schreibt man immer klein.

## Das Design

<img src="src-tauri/icons/128x128@2x.png" width="96" align="right" alt="Der Vogel: violette Kachel mit Auge, spitzer Ecke als Schnabel und einem Flügel aus sechs Farben">

Das Design heißt „Federkunst“. Jede der sechs Werkzeuggruppen ist eine Feder mit eigener Farbe, und die Farbe begleitet dich bis ins Werkzeug.

Das Logo war zuerst eine einzelne Feder, daraus wurde der Vogel. Sein Körper ist dieselbe Kachel wie bei den Symbolen der Gruppen. Drei Ecken sind rund, die spitze oben rechts ist sein Schnabel. Der Flügel besteht aus den sechs Federn. In der App blinzelt er, schaut dir zu und schlüpft bei jedem Start aus dem Ei.

## Installieren

Die Dateien für Mac und Windows liegen unter [Releases](../../releases/latest), die für Linux [hier](../../releases/tag/v0.9.0-linux-experimental). Diese Dateien sind nicht signiert, deshalb fragt das System beim ersten Öffnen nach.

### Windows 10 und 11 (64 Bit)

**Am einfachsten über den [Microsoft Store](https://apps.microsoft.com/detail/9NGB3RSL7SRW?hl=de&gl=DE):** Dort erscheint keine Warnung, und der Store hält plumari aktuell. Neue Versionen kommen dort oft etwas später an als hier, weil Microsoft sie erst prüft. Die Store-Version hat eigene Einstellungen und übernimmt nichts aus einer Installation von GitHub.

**Mit dem Installer von GitHub:**

1. `plumari_…_x64-setup.exe` herunterladen und doppelklicken. Administratorrechte sind nicht nötig.
2. Erscheint „Der Computer wurde durch Windows geschützt“, auf **Weitere Informationen** und dann auf **Trotzdem ausführen** klicken.

Fehlt auf dem PC die Komponente WebView2 von Microsoft, lädt der Installer sie nach. Nur dafür ist Internet nötig.

### Mac mit Apple-Chip (ab macOS 14)

1. `plumari_…_mac-apple-silicon.zip` herunterladen, öffnen und plumari in den Ordner **Programme** ziehen.
2. plumari einmal öffnen und die Meldung schließen.
3. In den **Systemeinstellungen** unter **Datenschutz & Sicherheit** auf **Dennoch öffnen** klicken.

### Linux (experimentell)

- **Ubuntu ab 22.04, Debian ab 13, Linux Mint ab 21:** [.deb herunterladen](../../releases/download/v0.9.0-linux-experimental/plumari_0.9.0_linux_x64.deb) und doppelklicken.
- **Andere Systeme (etwa Fedora, Arch):** [AppImage herunterladen](../../releases/download/v0.9.0-linux-experimental/plumari_0.9.0_linux_x64.AppImage), in den Eigenschaften der Datei das Ausführen erlauben und doppelklicken.

Beide brauchen einen 64-Bit-Computer mit Intel oder AMD. Die Linux-Version lief bisher nur auf virtuellen Systemen. Was noch nicht geht, steht [auf ihrer Seite](../../releases/tag/v0.9.0-linux-experimental).

Lade plumari nur von dieser Seite herunter.

## Deine Daten

- Alles wird auf deinem Gerät verarbeitet. Die Werkzeuge haben keinen Zugang zum Internet, das sperrt eine feste Regel in der App.
- Ins Internet geht die Suche nach Updates: plumari fragt bei GitHub nach einer neuen Version und lädt sie herunter. GitHub sieht dabei wie bei jedem Seitenaufruf deine IP-Adresse. In den Einstellungen kannst du das ausschalten. Die Version aus dem Microsoft Store fragt nicht bei GitHub, sie bekommt Updates vom Store.
- Die KI für frei formulierte Regeln lädt plumari nur nach deinem Klick, von Hugging Face und GitHub. Auch sie sehen dabei deine IP-Adresse. Deine Texte und Dateien werden nie mitgeschickt.
- Es gibt kein Konto, keine Werbung und keine Statistik.
- Ergebnisse landen im Ordner **Downloads**. Vorhandene Dateien werden nie überschrieben.
- Deine Dokumente bleiben in der App, bis du sie löschst. In den Einstellungen kannst du alles exportieren, wieder einlesen oder löschen.

## Gut zu wissen

- Schließt du das Fenster, bleibt plumari in der Menüleiste oder neben der Uhr. Beenden geht dort über den Vogel.
- Beim ersten Start zeigt dir ein kurzer Rundgang das Wichtigste. Du kannst ihn überspringen und in der Hilfe wieder aufrufen.
- Hilfe gibt es danach nur, wenn du sie rufst: links unten, in der Suche mit „Hilfe“ oder „Wie geht …“, und in jedem Werkzeug über das Fragezeichen.
- plumari spricht Deutsch und Englisch und hat ein helles und ein dunkles Aussehen.
- Weniger Bewegung gibt es unter **Einstellungen**, **Bewegung**, **Ruhig**.
- plumari lädt neue Versionen selbst herunter und installiert sie beim nächsten Start. Nur Version 0.1.2 kann das noch nicht: Installiere die neue Version dort einmal von Hand über die alte.

## Mitmachen

Fehlt dir ein Werkzeug? Klick in plumari links unten auf **Hilfe und Ideen**.

Etwas geht nicht? Schreib ein [Issue](../../issues) mit deinem System, der Version und dem, was du gemacht hast. Ein Bildschirmfoto hilft, aber bitte ohne private Angaben.

Wie die App aufgebaut ist und wie man sie baut, steht in [docs/ENTWICKLUNG.md](docs/ENTWICKLUNG.md). Was für Beiträge gilt, steht in [CONTRIBUTING.md](CONTRIBUTING.md).

## Lizenz

plumari ist freie Software (Open Source) unter der [GNU Affero General Public License, Version 3](LICENSE), kurz AGPL-3.0. Das heißt:

- Du darfst plumari kostenlos benutzen, privat und bei der Arbeit.
- Du darfst den Code ansehen, ändern und weitergeben, auch gegen Geld.
- Gibst du plumari weiter, auch verändert, bekommen die Empfänger den Quellcode unter derselben Lizenz. Das gilt auch, wenn du eine veränderte Fassung im Internet zum Benutzen anbietest.
- Name und Logo bleiben plumari vorbehalten: [Name und Logo](TRADEMARKS.md).

Verbindlich ist der englische Lizenztext mit der Zusatzerlaubnis für App Stores in [NOTICE](NOTICE). Ältere Versionen behalten ihre Lizenz: 0.1.2 die MIT-Lizenz, 0.1.3 bis 0.10.0 die PolyForm Shield License 1.0.0.

Die verwendete Software und die Schriften haben eigene Lizenzen. Sie stehen in [public/licenses.txt](public/licenses.txt) und in der App unter Einstellungen, einen Überblick gibt [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Rechtliches

[Impressum](https://impressum.plumari.app) · [Datenschutz](DATENSCHUTZ.md) · [Sicherheitslücke melden](SECURITY.md)

plumari überschreibt keine Originale, kann aber wie jede Software Fehler machen. Prüf ein Ergebnis, bevor du das Original löschst oder dich darauf verlässt, vor allem bei Texterkennung, Rechnern und KI.
