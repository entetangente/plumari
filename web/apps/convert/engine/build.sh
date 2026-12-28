#!/bin/sh
# Builds open-old.wasm: FFmpeg's readers and decoders, LGPL parts only, no encoders, no network.
# Needs emsdk (source emsdk_env.sh first) and the unpacked source of FFmpeg 8.0:
#   https://codeload.github.com/FFmpeg/FFmpeg/tar.gz/refs/tags/n8.0
# Use: sh build.sh <ffmpeg-source> <output-folder>
set -e
here=$(cd "$(dirname "$0")" && pwd); src=$(cd "$1" && pwd); mkdir -p "$2"; to=$(cd "$2" && pwd)
flags="-O3 -msimd128"
cd "$src"
[ -f ffbuild/config.mak ] || emconfigure ./configure --prefix="$src/out" --target-os=none --arch=x86_32 --enable-cross-compile \
  --cc=emcc --cxx=em++ --ar=emar --ranlib=emranlib --nm=emnm --disable-asm --disable-inline-asm --disable-stripping \
  --disable-programs --disable-doc --disable-debug --disable-autodetect --disable-network --disable-pthreads --disable-w32threads --disable-os2threads \
  --disable-everything --disable-avdevice --disable-avfilter --enable-swscale --enable-swresample \
  --extra-cflags="$flags" \
  --enable-demuxer=avi,asf,flv,live_flv,mpegps,mpegts,mpegvideo,m4v,mov,matroska,mp3,aac,ac3,eac3,amr,amrnb,amrwb,aiff,au,wav,w64,ogg,flac,ape,wv,tta,caf,gif,dv,rm \
  --enable-decoder=mpeg1video,mpeg2video,mpeg4,msmpeg4v1,msmpeg4v2,msmpeg4v3,wmv1,wmv2,wmv3,vc1,flv,h261,h263,h263i,h263p,h264,vp6,vp6a,vp6f,mjpeg,mjpegb,dvvideo,cinepak,msvideo1,msrle,indeo3,indeo4,indeo5,svq1,svq3,rv10,rv20,rv30,rv40,rawvideo,huffyuv,gif,qtrle,rpza \
  --enable-decoder=mp1float,mp2float,mp3float,aac,aac_latm,ac3,eac3,alac,flac,vorbis,opus,amrnb,amrwb,wmav1,wmav2,wmapro,wmalossless,wmavoice,ape,wavpack,tta,cook,ra_144,ra_288,nellymoser,adpcm_ms,adpcm_ima_wav,adpcm_ima_qt,adpcm_swf,adpcm_yamaha,gsm,gsm_ms,qdm2,mace3,mace6 \
  --enable-decoder=pcm_s8,pcm_u8,pcm_s16le,pcm_s16be,pcm_s24le,pcm_s24be,pcm_s32le,pcm_s32be,pcm_f32le,pcm_f32be,pcm_f64le,pcm_f64be,pcm_alaw,pcm_mulaw,pcm_bluray,pcm_dvd \
  --enable-decoder=tiff,psd,targa,jpeg2000,pcx,sgi,pbm,pgm,ppm,pam,dds,sunrast \
  --enable-parser=mpegvideo,mpeg4video,vc1,h261,h263,h264,mjpeg,mpegaudio,aac,aac_latm,ac3,amr,flac,vorbis,opus,cook,gsm,gif,rv34 \
  --enable-bsf=vc1_asftorcv,h264_mp4toannexb
grep -E "CONFIG_(GPL|NONFREE|VERSION3) 1" config.h && { echo "Not LGPL 2.1"; exit 1; }
emmake make -j"$(nproc)" >/dev/null
emcc $flags -I. "$here/shim.c" libavformat/libavformat.a libavcodec/libavcodec.a libswscale/libswscale.a libswresample/libswresample.a libavutil/libavutil.a \
  -o "$to/open-old.mjs" --no-entry -sMODULARIZE -sEXPORT_ES6 -sENVIRONMENT=worker -sINITIAL_MEMORY=33554432 -sALLOW_MEMORY_GROWTH -sMAXIMUM_MEMORY=2GB -sSTACK_SIZE=1MB -sFILESYSTEM=0 \
  -sEXPORTED_FUNCTIONS=_malloc,_free -sEXPORTED_RUNTIME_METHODS=HEAPU8,HEAPF32,UTF8ToString,stringToNewUTF8 -sINCOMING_MODULE_JS_API=wasmBinary,locateFile
ls -l "$to"
