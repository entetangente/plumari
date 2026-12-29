#!/bin/sh
# Builds "plumari Test", which lives beside plumari with its own data. Stays on this computer.
set -e
cd "$(dirname "$0")/.."
VITE_TEST="$(date '+%d.%m.%Y %H:%M')"
export VITE_TEST
if [ "$1" = win ]; then
  sh scripts/build-win.sh --config src-tauri/tauri.test.conf.json
  mkdir -p release/test
  cp "src-tauri/target/x86_64-pc-windows-gnu/release/bundle/nsis/plumari Test_"*-setup.exe release/test/plumari-test-setup.exe
  exit
fi
if [ "$1" = linux ]; then
  sh scripts/build-linux.sh --config src-tauri/tauri.test.conf.json
  exit
fi
rm -rf src-tauri/target/release/bundle/macos
sh scripts/build-app.sh --bundles app --config src-tauri/tauri.test.conf.json
pkill -x plumari-test && sleep 1 || true
rm -rf "/Applications/plumari Test.app"
ditto "src-tauri/target/release/bundle/macos/plumari Test.app" "/Applications/plumari Test.app"
open "/Applications/plumari Test.app"
