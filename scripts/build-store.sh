#!/bin/sh
# Builds the program for the Microsoft Store: no updater, and the engine of the language model is part of
# the package. scripts/store/pack.mjs makes the MSIX out of it. Runs on Linux with gcc-mingw-w64-x86-64.
set -e
cd "$(dirname "$0")/.."
export VITE_STORE=1
CARGO_ENCODED_RUSTFLAGS="$(printf -- '--remap-path-prefix=%s=app\037--remap-path-prefix=%s=home' "$PWD" "$HOME")"
export CARGO_ENCODED_RUSTFLAGS
node scripts/licenses.mjs
npx tauri build --target x86_64-pc-windows-gnu --no-bundle --config src-tauri/tauri.store.conf.json "$@"
if grep -qa "$HOME/" src-tauri/target/x86_64-pc-windows-gnu/release/plumari.exe; then echo "Private path in the program" >&2; exit 1; fi
# The entry for the right mouse button in the Explorer, once more under the name of the test package.
menu() {
  x86_64-w64-mingw32-gcc -shared -s -O2 -Wall "-DTITLE=L\"$1\"" -o "src-tauri/target/x86_64-pc-windows-gnu/release/$2" \
    scripts/store/menu.c scripts/store/menu.def -static-libgcc -lole32 -luuid -lshlwapi
}
menu "plumari" plumari-menu.dll
menu "plumari Store-Test" plumari-menu-test.dll
