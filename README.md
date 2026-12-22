<p align="center">
  <img src="src-tauri/icons/128x128@2x.png" width="112" alt="Der Vogel von plumari">
</p>

<h1 align="center">plumari</h1>

<p align="center">
  47 kleine Werkzeuge in einer App für Mac und Windows.<br>
  Ohne Konto, ohne Hochladen, ohne Internet.
</p>

<p align="center">
  <a href="../../releases/latest"><b>Herunterladen</b></a> ·
  <a href="README.en.md">English</a> ·
  <a href="docs/ENTWICKLUNG.md">Selbst bauen</a>
</p>

<p align="center">
  <img src="docs/start-animation.gif" width="720" alt="Beim Start schlüpft der Vogel aus einem Ei und öffnet die App in sechs Farben">
</p>

## Was hast du?

Mit dieser Frage beginnt plumari. Du tippst etwas ein, fügst es ein oder ziehst eine Datei hinein, und plumari schlägt das passende Werkzeug vor. Bei `350 °F` steht die Umrechnung sofort da, bei einer Tabelle, einem Link oder einem PDF kommen die Werkzeuge, die damit etwas anfangen können.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/start-dunkel.png">
  <img src="docs/start-hell.png" alt="Startseite von plumari mit Eingabefeld und den sechs Werkzeuggruppen">
</picture>

## Schnellsuche

`Alt + Umschalt + Leertaste` (auf dem Mac `⌥ ⇧ Leertaste`) öffnet ein kleines Fenster über jedem Programm. Es erkennt, was gerade in der Zwischenablage liegt. Die Zwischenablage wird nur in diesem Moment gelesen, nie im Hintergrund. Das Tastenkürzel lässt sich in den Einstellungen ändern.

<p align="center">
  <img src="docs/schnellsuche.png" width="640" alt="Schnellsuche: 350 °F ergibt 176,667 °C">
</p>

## Die Werkzeuge

| | |
|---|---|
| **Dateien** | Bilder verkleinern und umwandeln, PDFs zusammenfügen, E-Rechnungen lesen, ZIP öffnen und erstellen, Videos schneiden, umwandeln und als GIF speichern, Ton herausziehen, CSV zu JSON |
| **Rechnen** | Prozent, Einheiten, Datumsdifferenz, Mehrwertsteuer, Notizrechner, Kredit, Sparen, Inflation |
| **Text** | Wörter zählen, Schreibweise ändern, Texte vergleichen, Text anonymisieren, Lorem Ipsum |
| **Gestalten** | Farben umrechnen, Kontrast prüfen, SVG optimieren, Favicon und App-Icons erstellen |
| **Entwickeln** | JSON, Base64, URL, UUID, JWT, Regex, CSS-Verlauf, CSS-Schatten, CSS-Bewegung, fließende Schriftgrößen, CSS formatieren |
| **Alltag** | QR-Codes, Passwörter, Zeitzonen, Gewinner und Teams auslosen, Zufallszahlen, Würfel und Münze |

![Der JSON-Formatter mit Eingabe links und Ergebnis rechts](docs/werkzeug.png)

## Installieren

Die Dateien liegen unter [Releases](../../releases/latest). plumari ist noch jung und nicht signiert, deshalb fragt das System beim ersten Öffnen nach.

### Windows 10 und 11 (64 Bit)

1. `plumari_…_x64-setup.exe` herunterladen und doppelklicken. Administratorrechte sind nicht nötig.
2. Erscheint „Der Computer wurde durch Windows geschützt“, auf **Weitere Informationen** und dann auf **Trotzdem ausführen** klicken.

Fehlt auf dem PC die Komponente WebView2 von Microsoft, lädt der Installer sie nach. Nur dafür ist Internet nötig.

### Mac mit Apple-Chip (ab macOS 14)

1. `plumari_…_mac-apple-silicon.zip` herunterladen, öffnen und plumari in den Ordner **Programme** ziehen.
2. plumari einmal öffnen und die Meldung schließen.
3. In den **Systemeinstellungen** unter **Datenschutz & Sicherheit** auf **Dennoch öffnen** klicken.

Lade plumari nur von dieser Seite herunter.

## Deine Daten

- Alles wird auf deinem Gerät verarbeitet. Eine feste Regel in der App sperrt Verbindungen ins Internet.
- Es gibt kein Konto, keine Werbung und keine Statistik.
- Ergebnisse landen im Ordner **Downloads**. Vorhandene Dateien werden nie überschrieben.
- Deine Dokumente bleiben in der App, bis du sie löschst. In den Einstellungen kannst du alles exportieren, wieder einlesen oder löschen.

## Gut zu wissen

- Schließt du das Fenster, bleibt plumari in der Menüleiste oder neben der Uhr. Beenden geht dort über den Vogel.
- plumari spricht Deutsch und Englisch und hat ein helles und ein dunkles Aussehen.
- Weniger Bewegung gibt es unter **Einstellungen**, **Bewegung**, **Ruhig**.
- plumari aktualisiert sich noch nicht von selbst. Eine neue Version installierst du einfach über die alte.

## Mitmachen

Etwas geht nicht oder fehlt? Schreib ein [Issue](../../issues) mit deinem System, der Version und dem, was du gemacht hast. Ein Bildschirmfoto hilft, aber bitte ohne private Angaben.

Wie die App aufgebaut ist und wie man sie baut, steht in [docs/ENTWICKLUNG.md](docs/ENTWICKLUNG.md).

## Lizenz

plumari steht unter der [MIT-Lizenz](LICENSE). Du darfst den Code benutzen, ändern und weitergeben, solange der Lizenztext dabei bleibt. Die Lizenzen der verwendeten Software und Schriften stehen in [public/licenses.txt](public/licenses.txt) und in der App unter Einstellungen.
