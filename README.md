# plumari für den Mac

Alle Werkzeuge von plumari als eigenständige App, ohne Konto und ohne Internet. Gebaut mit Tauri, später auch für Windows.

- `npm run app:build` baut die App nach `src-tauri/target/release/bundle/macos`. Das Skript entfernt Pfade dieses Rechners und bricht ab, wenn doch einer im Programm steht.
- `npm run sync -- <Ordner der Web-App>` holt die Werkzeuge neu aus der Web-App nach `web/`. In `web/` nichts von Hand ändern.
- `src/` ist die Oberfläche der App, `src-tauri/` der Teil für Fenster, Kürzel, Menüleiste und Speichern.
- Selbsttest: mit `VITE_SELFTEST=1` gebaut, prüft die App alle Werkzeuge im echten Fenster (`src/selftest.ts`).

Nutzerdaten liegen unter `~/Library/WebKit/io.plumari.desktop`, Ergebnisse in Downloads.
