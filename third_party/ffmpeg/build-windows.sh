#!/usr/bin/env bash
# LGPL FFmpeg for the Windows app (x86_64), built in MSYS2 MINGW64 from the same sources as build-android.sh.
# The same components, with Media Foundation's H.264/HEVC encoders in place of MediaCodec (context/DECISIONS.md).
# Needs mingw gcc, nasm, cmake, ninja and meson. Usage, from an MSYS2 shell:
#   bash third_party/ffmpeg/build-windows.sh [lame|opus|dav1d|vpx|ffmpeg|all]
# No GPL and no nonfree parts: --disable-gpl --disable-nonfree, and no x264/x265.
set -euo pipefail

SRC=${SRC:-/d/dev/media/src}
WORK=${WORK:-/d/dev/media/build-win}
OUT=${OUT:-/d/dev/media/out/win-x64}
JOBS=${JOBS:-6}
export PATH=/mingw64/bin:/usr/bin:$PATH
export CFLAGS="-O2" CXXFLAGS="-O2"
export PKG_CONFIG_PATH=$OUT/lib/pkgconfig PKG_CONFIG_LIBDIR=$OUT/lib/pkgconfig
mkdir -p "$WORK" "$OUT/lib"
# Only the static archives, ahead of the toolchain's own folder, so no MinGW DLL has to ship with the app.
cp /mingw64/lib/{libz.a,libwinpthread.a} "$OUT/lib/"
cp /mingw64/lib/libwinpthread.a "$OUT/lib/libpthread.a"
export LDFLAGS="-L$(cygpath -m "$OUT")/lib -static-libgcc"

lame() { # LGPL 2+. MP3 encoder only.
  rm -rf "$WORK/lame" && mkdir -p "$WORK/lame" && cd "$WORK/lame"
  # LAME 3.100 predates C23, gcc's default now.
  CFLAGS="-O2 -std=gnu17" "$SRC/lame-3.100/configure" --build=x86_64-w64-mingw32 --host=x86_64-w64-mingw32 --prefix="$OUT" \
    --disable-shared --enable-static --disable-frontend --disable-decoder --disable-gtktest
  make -j"$JOBS" && make install
}

opus() { # BSD-3.
  cmake -S "$SRC/opus-1.5.2" -B "$WORK/opus" -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$(cygpath -m "$OUT")" \
    -DBUILD_SHARED_LIBS=OFF -DOPUS_BUILD_PROGRAMS=OFF -DOPUS_BUILD_TESTING=OFF -DOPUS_STACK_PROTECTOR=OFF -DOPUS_FORTIFY_SOURCE=OFF
  cmake --build "$WORK/opus" && cmake --install "$WORK/opus"
}

dav1d() { # BSD-2. AV1 decoder.
  rm -rf "$WORK/dav1d"
  meson setup "$WORK/dav1d" "$SRC/dav1d-1.5.1" --prefix="$(cygpath -m "$OUT")" --libdir lib --buildtype release \
    --default-library static -Denable_tools=false -Denable_tests=false -Denable_examples=false
  ninja -C "$WORK/dav1d" install
}

vpx() { # BSD-3. VP9 encoder only (FFmpeg decodes VP8/VP9 itself).
  rm -rf "$WORK/vpx" && mkdir -p "$WORK/vpx" && cd "$WORK/vpx"
  "$SRC/libvpx-1.15.0/configure" --target=x86_64-win64-gcc --as=nasm --prefix="$OUT" --disable-shared --enable-static \
    --disable-examples --disable-tools --disable-docs --disable-unit-tests --disable-vp8 --disable-vp9-decoder \
    --disable-webm-io --disable-libyuv --enable-vp9-highbitdepth
  make -j"$JOBS" && make install
}

ffmpeg() { # LGPL 2.1+. Shared libraries plus the ffmpeg and ffprobe programs.
  rm -rf "$WORK/ffmpeg" && mkdir -p "$WORK/ffmpeg" && cd "$WORK/ffmpeg"
  local demux="mov,matroska,avi,mp3,aac,ogg,flac,wav,gif,image2,srt,webvtt,concat,amr,mpegts,image_jpeg_pipe,image_png_pipe,image_webp_pipe,image_bmp_pipe,ffmetadata"
  local dec="h264,hevc,vp8,vp9,libdav1d,mpeg4,h263,aac,aac_latm,mp3float,mp3,opus,vorbis,flac,alac,amrnb,amrwb,pcm_s16le,pcm_s16be,pcm_s24le,pcm_s32le,pcm_f32le,pcm_u8,pcm_alaw,pcm_mulaw,gif,png,mjpeg,webp,bmp,subrip,srt,webvtt,mov_text,ass"
  local enc="aac,libmp3lame,libopus,flac,pcm_s16le,pcm_s24le,libvpx_vp9,mpeg4,gif,png,mjpeg,h264_mf,hevc_mf,subrip,srt,webvtt,mov_text"
  local mux="mp4,mov,ipod,webm,matroska,mp3,ogg,opus,flac,wav,gif,adts,srt,webvtt,image2,null,pcm_s16le"
  local parse="h264,hevc,aac,aac_latm,mpegaudio,vp8,vp9,av1,opus,vorbis,flac,png,mjpeg,gif,webp"
  local filt="scale,crop,transpose,fps,trim,atrim,concat,volume,loudnorm,afade,fade,aresample,setpts,asetpts,atempo,overlay,palettegen,paletteuse,lutyuv,colorlevels,gblur,areverse,reverse,hflip,vflip,pad,highpass,lowpass,afftdn,equalizer,showwaves,showwavespic,showspectrum,showspectrumpic,format,aformat,null,anull,split,asplit,amix,pan,apad,tpad,setsar,setdar,xfade,color,anullsrc,volumedetect,astats,silencedetect,ebur128,hue,colorchannelmixer,rotate,amerge,channelsplit,aevalsrc,select,thumbnail,tile,zoompan,scale2ref,asetrate,alimiter,silenceremove,adelay,aloop,loop,acompressor,showfreqs,drawbox"
  "$SRC/ffmpeg-7.1.1/configure" --prefix="$OUT" --target-os=mingw32 --arch=x86_64 \
    --pkg-config=pkg-config --pkg-config-flags=--static \
    --extra-cflags="-O2 -I$(cygpath -m "$OUT")/include" --extra-ldflags="$LDFLAGS" \
    --disable-gpl --disable-nonfree --enable-shared --disable-static --disable-doc --disable-ffplay \
    --disable-avdevice --disable-postproc --disable-network --disable-debug --disable-autodetect \
    --disable-everything --enable-w32threads --enable-mediafoundation --enable-zlib \
    --enable-libmp3lame --enable-libopus --enable-libvpx --enable-libdav1d \
    --enable-demuxer=$demux --enable-decoder=$dec --enable-encoder=$enc --enable-muxer=$mux --enable-parser=$parse \
    --enable-filter=$filt --enable-bsfs --enable-protocol=file,pipe,fd || { tail -40 ffbuild/config.log; exit 1; }
  make -j"$JOBS" && make install
  strip "$OUT"/bin/{ffmpeg,ffprobe}.exe "$OUT"/bin/*.dll
}

case "${1:-all}" in
  all) lame; opus; dav1d; vpx; ffmpeg ;;
  *) "$1" ;;
esac
