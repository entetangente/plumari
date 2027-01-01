# plumari entwickeln

plumari besteht aus einer Oberfläche in React und einem kleinen Teil in Rust, verbunden durch [Tauri 2](https://v2.tauri.app). Alle Werkzeuge laufen in der Oberfläche. Rust kümmert sich um Fenster, Tastenkürzel, Menüleiste und das Speichern.

## Voraussetzungen

- [Node.js](https://nodejs.org) (benutzt wird Version 26)
- [Rust](https://rustup.rs) und die [Systemvoraussetzungen von Tauri](https://v2.tauri.app/start/prerequisites/)

## Loslegen

```bash
npm ci
npm run app:dev
```

`npm run dev` zeigt nur die Oberfläche im Browser.

## Bauen

**Mac-App auf dem Mac**, Ergebnis in `src-tauri/target/release/bundle/macos/`:

```bash
npm run app:build -- --bundles app
```

**Windows-Installer auf dem Mac**, Ergebnis in `src-tauri/target/x86_64-pc-windows-gnu/release/bundle/nsis/`. Einmalig nötig:

```bash
rustup target add x86_64-pc-windows-gnu
```

```bash
brew install zig llvm@22 makensis
```

Danach:

```bash
npm run app:build:win
```

Beide Skripte schreiben zuerst `public/licenses.txt` neu und entfernen Ordnernamen des eigenen Rechners aus dem Programm. Steht trotzdem noch einer darin, brechen sie ab.

**Paket für den Microsoft Store**, gebaut unter Linux mit `gcc-mingw-w64-x86-64`:

```bash
sh scripts/build-store.sh
```

Danach packt `scripts/store/pack.mjs` das MSIX, was es dafür braucht, steht oben in der Datei. Diese Fassung sucht nicht selbst nach Updates, bringt llama.cpp im Paket mit und hat keinen Eintrag im Rechtsklick des Explorers. Im Code entscheiden darüber `store()` in `src-tauri/src/lib.rs` und `STORE` in `src/look.ts`.

## Test-App

```sh
npm run app:test         # baut „plumari Test“ und öffnet es auf dem Mac
npm run app:test -- win  # baut die Testfassung für Windows nach release/test
```

„plumari Test“ läuft neben der normalen App, mit eigenen Daten, orangem Symbol und eigenem Kürzel. Es sucht nicht nach Updates und wird nicht veröffentlicht.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/` | Oberfläche der App: Startseite, Leiste, Schnellsuche, Start-Animation, Einstellungen |
| `web/` | Die Werkzeuge, übernommen aus der Web-App |
| `src-tauri/` | Der Teil in Rust, Rechte, Symbole und Einstellungen für beide Systeme |
| `scripts/` | Bauen, Lizenzliste, Übernahme aus der Web-App |
| `docs/` | Bilder und Anleitungen |

`web/` wird von `npm run sync -- <Ordner der Web-App>` erzeugt. Änderungen von Hand gehen dort beim nächsten Mal verloren.

## Gut zu wissen

- **Kein Internet für die Werkzeuge:** Die Sperre steht als `csp` in `src-tauri/tauri.conf.json`. Ins Netz gehen nur `src-tauri/src/update.rs` und, nach einem Klick auf „Laden“, `src-tauri/src/model.rs`.
- **Sprachmodell:** `src-tauri/src/ai.rs` nennt Adresse, Größe und Prüfsumme des Modells und der Pakete von llama.cpp. Alle drei Angaben gehören zusammen: beim Wechsel auf eine neue Version das Paket laden, `shasum -a 256` und die Größe in Bytes eintragen. plumari nimmt nur Dateien, deren Prüfsumme stimmt.
- **Updates:** `src/updates.ts` entscheidet, wann gesucht wird. `update.rs` lädt das Paket, prüft die Signatur und installiert es beim nächsten Start.
- **Ideen:** `src/idea.tsx` öffnet ein ausgefülltes Issue im Browser. Die App selbst schickt nichts ab.
- **Dateien in Dokumenten** liegen in einer eigenen Datenbank (`src/files-store.ts`), weil WebKit sie sonst nach einem Neustart nicht mehr lesen kann.
- **Windows** hat eigene Fenstereinstellungen in `src-tauri/tauri.windows.conf.json`. Die Fensterknöpfe zeichnet `src/window-buttons.tsx`. Animationen laufen dort auch, wenn Windows seine Effekte ausgeschaltet hat. Es zählt der Schalter in der App.
- **Selbsttest:** Mit `VITE_SELFTEST=1` gebaut, öffnet die App alle Werkzeuge im echten Fenster und legt einen Bericht in Downloads ab (`src/selftest.ts`).

## Neue Version

1. Versionsnummer in `package.json`, `src-tauri/tauri.conf.json` und `src-tauri/Cargo.toml` ändern.
2. `npm run app:release` baut und signiert beide Fassungen und legt alles in `release/<Version>` ab.
3. Auf GitHub ein Release mit dem Tag `v<Version>` anlegen und **alle** Dateien aus dem Ordner anhängen. `latest.json` sagt den installierten Apps, dass es eine neue Version gibt.

Zum Signieren braucht das Skript den privaten Schlüssel. Er liegt außerhalb des Projekts und gehört nie ins Repository. Ohne ihn nehmen installierte Apps keine Updates mehr an.
