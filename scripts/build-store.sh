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
