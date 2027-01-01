#!/bin/sh
# Builds the Linux version (AppImage and .deb) on Linux, best inside scripts/linux/Dockerfile:
# a program only runs on systems at least as new as the one it was built on.
set -e
cd "$(dirname "$0")/.."
export PATH="$HOME/.cargo/bin:$PATH"
# The tools that pack the AppImage are AppImages themselves. This way they need no FUSE.
export APPIMAGE_EXTRACT_AND_RUN=1
sep=$(printf '\037')
export CARGO_ENCODED_RUSTFLAGS="--remap-path-prefix=$HOME/.cargo=/cargo${sep}--remap-path-prefix=$HOME/.rustup=/rustup${sep}--remap-path-prefix=$PWD=/plumari"
OUT="${CARGO_TARGET_DIR:-src-tauri/target}/release"
rm -rf "$OUT/bundle"
node scripts/licenses.mjs
npx tauri build "$@"
for f in "$OUT/plumari" "$OUT/plumari-test"; do
  if [ -f "$f" ] && grep -qaF "$HOME/" "$f"; then echo "The program contains paths of this computer. Do not pass it on." >&2; exit 1; fi
done
sh scripts/linux/deb.sh "$OUT"/bundle/deb/*.deb
# These are GPL and may not be inside.
if find "$OUT"/bundle/appimage -name 'libjbig*' -o -name 'libayatana-indicator*' -o -name 'libayatana-ido*' | grep .; then echo "The AppImage contains GPL libraries." >&2; exit 1; fi
ls -l "$OUT"/bundle/*/*.AppImage "$OUT"/bundle/*/*.deb
