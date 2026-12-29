#!/bin/sh
# Builds the Mac and Windows versions, signs all and writes everything a release needs to release/<version>.
# Publishes nothing. The key stays outside the project: PLUMARI_KEY, else ~/.plumari-keys/updater.key.
set -e
cd "$(dirname "$0")/.."
TAURI_SIGNING_PRIVATE_KEY="$(cat "${PLUMARI_KEY:-$HOME/.plumari-keys/updater.key}")"
TAURI_SIGNING_PRIVATE_KEY_PASSWORD="${PLUMARI_KEY_PASSWORD:-}"
export TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PASSWORD
V="$(node -p 'require("./package.json").version')"
OUT="release/$V"
MAC=src-tauri/target/release/bundle/macos
WIN=src-tauri/target/x86_64-pc-windows-gnu/release/bundle/nsis
SIGN='{"bundle":{"createUpdaterArtifacts":true}}'
rm -rf "$OUT" "$MAC" "$WIN"
mkdir -p "$OUT"
sh scripts/build-app.sh --bundles app --config "$SIGN"
sh scripts/build-win.sh --config "$SIGN"
ditto -c -k --norsrc --keepParent "$MAC/plumari.app" "$OUT/plumari_${V}_mac-apple-silicon.zip"
cp "$MAC/plumari.app.tar.gz" "$OUT/plumari_${V}_mac-update.app.tar.gz"
cp "$WIN/plumari_${V}_x64-setup.exe" "$OUT/"
# Linux is built on Linux, see build-linux.sh. Put both files into release/linux before, else this version has none.
LIN="release/linux/plumari_${V}_amd64"
if [ -f "$LIN.AppImage" ]; then
  npx tauri signer sign "$LIN.AppImage" > /dev/null
  cp "$LIN.AppImage" "$LIN.deb" "$OUT/"
fi
V="$V" LINSIG="$LIN.AppImage.sig" MACSIG="$MAC/plumari.app.tar.gz.sig" WINSIG="$WIN/plumari_${V}_x64-setup.exe.sig" node -e '
const fs = require("fs"), { V, LINSIG, MACSIG, WINSIG } = process.env;
const at = (f) => `https://github.com/entetangente/plumari/releases/download/v${V}/${f}`;
const sig = (f) => fs.readFileSync(f, "utf8").trim();
console.log(JSON.stringify({ version: V, pub_date: new Date().toISOString(), platforms: {
  "darwin-aarch64": { url: at(`plumari_${V}_mac-update.app.tar.gz`), signature: sig(MACSIG) },
  "windows-x86_64": { url: at(`plumari_${V}_x64-setup.exe`), signature: sig(WINSIG) },
  ...(fs.existsSync(LINSIG) && { "linux-x86_64": { url: at(`plumari_${V}_amd64.AppImage`), signature: sig(LINSIG) } }),
} }, null, 2));' > "$OUT/latest.json"
ls -l "$OUT"
