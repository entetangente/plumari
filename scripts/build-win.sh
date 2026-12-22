#!/bin/sh
# Builds the Windows version on the Mac. Needs Rust with the target x86_64-pc-windows-gnu,
# and from Homebrew: zig (links), llvm@22 (resources, import libraries), nsis (installer).
set -e
cd "$(dirname "$0")/.."
LLVM="$(brew --prefix llvm@22)/bin"
TOOLS="$(mktemp -d)"
trap 'rm -rf "$TOOLS"' EXIT
ln -s "$LLVM/llvm-dlltool" "$TOOLS/x86_64-w64-mingw32-dlltool"
ln -s "$LLVM/llvm-windres" "$TOOLS/x86_64-w64-mingw32-windres"
ln -s "$LLVM/llvm-ar" "$TOOLS/x86_64-w64-mingw32-ar"
export PATH="$TOOLS:$HOME/.cargo/bin:$PATH:$LLVM"
export CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER="$PWD/scripts/win/zig-cc.sh"
# No folder names of this computer in the program. \037 separates, because the path has a space.
CARGO_ENCODED_RUSTFLAGS="$(printf -- '--remap-path-prefix=%s=app\037--remap-path-prefix=%s=home' "$PWD" "$HOME")"
export CARGO_ENCODED_RUSTFLAGS
# Without a language setting makensis stops on the Mac.
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
node scripts/licenses.mjs
npx tauri build --target x86_64-pc-windows-gnu "$@"
EXE=src-tauri/target/x86_64-pc-windows-gnu/release/plumari.exe
if grep -qa "$HOME" "$EXE"; then echo "Private path in $EXE" >&2; exit 1; fi
