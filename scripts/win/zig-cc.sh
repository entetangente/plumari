#!/bin/sh
# Links the Windows program with Zig, which brings its own C runtime, so Rust's parts for GCC are left out.
prev=""
for a in "$@"; do
  [ "$prev" = "-L" ] && [ -f "$a/WebView2Loader.dll.lib" ] && loader="$a/WebView2Loader.dll.lib"
  [ "$prev" = "-L" ] && [ -f "$a/libwindows.0.52.0.a" ] && windows52="$a/libwindows.0.52.0.a"
  prev="$a"
done
for a in "$@"; do
  shift
  case "$a" in
    -lgcc_eh) a=-lunwind ;;
    -lsynchronization) a=-lapi-ms-win-core-synch-l1-2-0 ;;
    -lwindows.0.52.0) a="$windows52" ;;
    -lWebView2Loader.dll) a="$loader" ;;
    -lgcc_s|-lgcc|-lmsvcrt|-lmingwex|-lmingw32|-l:libpthread.a|-nodefaultlibs|-nostartfiles|-fno-use-linker-plugin|-m64) continue ;;
    -Wl,--dynamicbase|-Wl,--disable-auto-image-base|*crt2.o|*rsbegin.o|*rsend.o) continue ;;
  esac
  set -- "$@" "$a"
done
exec zig cc -target x86_64-windows-gnu "$@"
