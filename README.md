# plumari für den Mac

Alle Werkzeuge von plumari als eigenständige App, ohne Konto und ohne Internet. Gebaut mit Tauri, später auch für Windows.

- `npm run app:build` baut die App nach `src-tauri/target/release/bundle/macos`. Das Skript entfernt Pfade dieses Rechners und bricht ab, wenn doch einer im Programm steht.
- `npm run sync -- <Ordner der Web-App>` holt die Werkzeuge neu aus der Web-App nach `web/`. In `web/` nichts von Hand ändern.
- `src/` ist die Oberfläche der App, `src-tauri/` der Teil für Fenster, Kürzel, Menüleiste und Speichern.
- Selbsttest: mit `VITE_SELFTEST=1` gebaut, prüft die App alle Werkzeuge im echten Fenster (`src/selftest.ts`).

Nutzerdaten liegen unter `~/Library/WebKit/io.plumari.desktop`, Ergebnisse in Downloads.

## Windows

`npm run app:build:win` builds the installer on the Mac (needs `rustup target add x86_64-pc-windows-gnu` and from Homebrew `zig`, `llvm@22`, `makensis`). Result: `src-tauri/target/x86_64-pc-windows-gnu/release/bundle/nsis/`.

- `src-tauri/tauri.windows.conf.json` replaces the window settings: no system frame, `src/window-buttons.tsx` draws the usual Windows buttons. The browser flag there keeps animations on when Windows has its effects switched off; the switch in the app still counts.
- CrossOver installs and starts the app, but its graphics stall in WebView2 (even a blank page with one canvas), so the look has to be checked on a real PC.
