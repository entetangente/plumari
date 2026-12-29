# The system the Linux version is built on: old enough for most systems in use, new enough for the web view.
# Needs Node and Rust from outside, see build-linux.sh. Behind a proxy, add its certificate first.
FROM ubuntu:22.04
ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update -qq && apt-get install -y -qq ca-certificates curl wget file build-essential pkg-config libwebkit2gtk-4.1-dev librsvg2-dev libxdo-dev libssl-dev patchelf xdg-utils gstreamer1.0-plugins-base gstreamer1.0-plugins-good
# The AppImage takes over every media plugin it finds here. Only what the web view plays and records with, all LGPL.
RUN cd /usr/lib/x86_64-linux-gnu/gstreamer-1.0 && for f in *.so; do case " coreelements app alsa audioconvert audiofx audiomixer audioparsers audiorate audioresample auparse autodetect deinterlace encoding flac gio icydemux id3demux interleave isomp4 jpeg lame level matroska mpg123 ogg opengl opus pbtypes playback png pulseaudio rawparse subparse theora typefindfunctions videoconvert videofilter videorate videoscale volume vorbis vpx wavenc wavparse " in *" $(echo "$f" | sed 's/^libgst//;s/\.so$//') "*) ;; *) rm "$f" ;; esac; done
# Pictures in TIFF only matter to GTK itself here, and libtiff needs libjbig, which is GPL.
RUN rm -f /usr/lib/x86_64-linux-gnu/gdk-pixbuf-2.0/2.10.0/loaders/libpixbufloader-tiff.so && /usr/lib/x86_64-linux-gnu/gdk-pixbuf-2.0/gdk-pixbuf-query-loaders --update-cache
