#!/bin/sh
# Completes the .deb that Tauri built: the entry for program menu and right mouse button, a description for the
# software centers and the licence, all under the name the desktops know plumari by. Needs dpkg-deb and gzip.
set -e
DEB="$1"
HERE="$(cd "$(dirname "$0")/../.." && pwd)"
IN="$HERE/src-tauri/linux"
D="$(mktemp -d)"
trap 'rm -rf "$D"' EXIT
dpkg-deb -R "$DEB" "$D/p"
BIN="$(ls "$D/p/usr/bin")"
if [ "$BIN" = plumari-test ]; then ID=app.plumari.plumari.test NAME="plumari Test"; else ID=app.plumari.plumari NAME=plumari; fi
V="$(dpkg-deb -f "$DEB" Version)"
S="$D/p/usr/share"
fill() {
  mkdir -p "$(dirname "$2")"
  sed -e "s|{name}|$NAME|g" -e "s|{id}|$ID|g" -e "s|{program}|$BIN|g" -e "s|{exec}|$BIN|g" -e "s|{version}|$V|g" \
    -e "s|{date}|$(date -u +%F)|g" -e "s|{types}|$(tr '\n' ';' < "$IN/types.txt")|g" "$1" > "$2"
}
rm -f "$S"/applications/*.desktop
fill "$IN/plumari.desktop" "$S/applications/$ID.desktop"
# A name at the end of the alphabet: plumari must not become the program for PDFs just by being there.
fill "$IN/open.desktop" "$S/applications/zz-$ID.desktop"
fill "$IN/kde.desktop" "$S/kio/servicemenus/$ID.desktop"
chmod 755 "$S/kio/servicemenus/$ID.desktop"
fill "$IN/nemo.nemo_action" "$S/nemo/actions/$ID.nemo_action"
[ "$BIN" = plumari ] && fill "$IN/metainfo.xml" "$S/metainfo/$ID.metainfo.xml"
find "$S/icons" -name '*.png' | while read -r f; do mv "$f" "$(dirname "$f")/$ID.png"; done
# The desktops look for 256x256, Tauri writes 256x256@2.
if [ -d "$S/icons/hicolor/256x256@2" ]; then mv "$S/icons/hicolor/256x256@2" "$S/icons/hicolor/256x256"; fi
mkdir -p "$S/icons/hicolor/64x64/apps"
T=""; [ "$BIN" = plumari ] || T="test/"
cp "$HERE/src-tauri/icons/${T}64x64.png" "$S/icons/hicolor/64x64/apps/$ID.png" 2>/dev/null || rmdir "$S/icons/hicolor/64x64/apps" "$S/icons/hicolor/64x64"
DOC="$S/doc/$(dpkg-deb -f "$DEB" Package)"
mkdir -p "$DOC"
{ cat "$HERE/NOTICE"; echo; echo "----"; echo; cat "$HERE/LICENSE"; } > "$DOC/copyright"
printf '%s (%s) stable; urgency=medium\n\n  * https://github.com/entetangente/plumari/releases\n\n -- plumari <info@plumari.app>  %s\n' "$(dpkg-deb -f "$DEB" Package)" "$V" "$(date -uR)" | gzip -9n > "$DOC/changelog.gz"
find "$D/p" -type d -exec chmod 755 {} +
find "$S" -type f ! -path '*/servicemenus/*' -exec chmod 644 {} +
sed -i "s/^Installed-Size:.*/Installed-Size: $(du -sk --apparent-size "$D/p/usr" | cut -f1)/; s/^Maintainer:.*/Maintainer: plumari <info@plumari.app>/" "$D/p/DEBIAN/control"
sed -i "s/^Depends: /Depends: libc6 (>= 2.35), /; /^Description:/,\$d" "$D/p/DEBIAN/control"
cat >> "$D/p/DEBIAN/control" <<'END'
Description: small tools on your own device
 Merge a PDF, shrink a picture, convert a file, check a text, work something out.
 Everything happens on your device, without an account, advertising or statistics.
END
(cd "$D/p" && find usr -type f -print0 | sort -z | xargs -0 md5sum > DEBIAN/md5sums)
dpkg-deb --root-owner-group -Zxz -b "$D/p" "$DEB" > /dev/null
