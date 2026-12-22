#!/bin/sh
# Builds the app without paths of this computer in the program (they would contain the user name).
set -e
cd "$(dirname "$0")/.."
export PATH="$HOME/.cargo/bin:$PATH"
sep=$(printf '\037')
export CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=$HOME/.cargo=/cargo${sep}--remap-path-prefix=$HOME/.rustup=/rustup${sep}--remap-path-prefix=$PWD=/plumari"
node scripts/licenses.mjs
npx tauri build "$@"
if strings -a src-tauri/target/release/bundle/macos/plumari.app/Contents/MacOS/plumari | grep -q "$HOME"; then
  echo "The program contains paths of this computer. Do not pass it on." >&2
  exit 1
fi
