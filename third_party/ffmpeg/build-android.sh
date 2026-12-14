#!/usr/bin/env bash
# LGPL FFmpeg for Android arm64, built in MSYS2 on Windows with the NDK's clang (build-plan/PHASE-08.md, step 0).
# Text on video is drawn by the app as a PNG and overlaid: drawtext needs HarfBuzz now, and eq/boxblur are GPL.
# Usage, from an MSYS2 shell:  bash third_party/ffmpeg/build-android.sh [lame|opus|freetype|dav1d|vpx|ffmpeg|all]
# Sources are unpacked in $SRC (see versions below); results land in $OUT/{lib,bin,include}.
# No GPL and no nonfree parts: --disable-gpl --disable-nonfree, and no x264/x265.
set -euo pipefail

# r27.0: the r27.1 install here lacks clang's arm_neon.h.
NDK=${NDK:-/c/Users/yashd/AppData/Local/Android/Sdk/ndk/27.0.12077973}
API=${API:-26}
SRC=${SRC:-/d/dev/media/src}
WORK=${WORK:-/d/dev/media/build}
OUT=${OUT:-/d/dev/media/out/arm64}
TC=$NDK/toolchains/llvm/prebuilt/windows-x86_64/bin
TARGET=aarch64-linux-android$API
export PATH=/mingw64/bin:/usr/bin:$TC:$PATH
export CC="$TC/clang.exe --target=$TARGET" CXX="$TC/clang++.exe --target=$TARGET"
export AR=$TC/llvm-ar.exe RANLIB=$TC/llvm-ranlib.exe STRIP=$TC/llvm-strip.exe NM=$TC/llvm-nm.exe
export CFLAGS="-O2 -fPIC" CXXFLAGS="-O2 -fPIC"
export PKG_CONFIG_PATH=$OUT/lib/pkgconfig PKG_CONFIG_LIBDIR=$OUT/lib/pkgconfig
mkdir -p "$WORK" "$OUT/lib"
# Android's libc has pthreads built in; libvpx's configure still links -lpthread, so give it an empty archive.
[ -f "$OUT/lib/libpthread.a" ] || "$AR" rcs "$OUT/lib/libpthread.a"
export LDFLAGS="-L$(cygpath -m "$OUT")/lib"
CMAKE_ANDROID=(-G Ninja -DCMAKE_TOOLCHAIN_FILE="$NDK/build/cmake/android.toolchain.cmake" -DANDROID_ABI=arm64-v8a
  -DANDROID_PLATFORM=$API -DCMAKE_BUILD_TYPE=Release -DCMAKE_INSTALL_PREFIX="$OUT" -DBUILD_SHARED_LIBS=OFF
  -DCMAKE_POSITION_INDEPENDENT_CODE=ON)

lame() { # LGPL 2+. MP3 encoder only: no decoder, no command-line program.
  rm -rf "$WORK/lame" && mkdir -p "$WORK/lame" && cd "$WORK/lame"
  "$SRC/lame-3.100/configure" --host=aarch64-linux-android --prefix="$OUT" --disable-shared --enable-static \
    --disable-frontend --disable-decoder --disable-gtktest
  make -j8 && make install
}

opus() { # BSD-3.
  cmake -S "$SRC/opus-1.5.2" -B "$WORK/opus" "${CMAKE_ANDROID[@]}" -DOPUS_BUILD_PROGRAMS=OFF -DOPUS_BUILD_TESTING=OFF
  cmake --build "$WORK/opus" && cmake --install "$WORK/opus"
}

freetype() { # FreeType Licence (BSD-style, with credit). For drawtext; no PNG/bzip2/brotli/HarfBuzz.
  cmake -S "$SRC/freetype-2.13.3" -B "$WORK/freetype" "${CMAKE_ANDROID[@]}" -DFT_DISABLE_BZIP2=ON -DFT_DISABLE_PNG=ON \
    -DFT_DISABLE_HARFBUZZ=ON -DFT_DISABLE_BROTLI=ON -DFT_DISABLE_ZLIB=ON
  cmake --build "$WORK/freetype" && cmake --install "$WORK/freetype"
}

dav1d() { # BSD-2. AV1 decoder.
  local cross=$WORK/android-arm64.meson
  cat > "$cross" <<CROSS
[binaries]
c = '$(cygpath -m "$TC/clang.exe")'
ar = '$(cygpath -m "$TC/llvm-ar.exe")'
strip = '$(cygpath -m "$TC/llvm-strip.exe")'
[built-in options]
c_args = ['--target=$TARGET', '-fPIC']
c_link_args = ['--target=$TARGET']
[host_machine]
system = 'android'
cpu_family = 'aarch64'
cpu = 'aarch64'
endian = 'little'
CROSS
  rm -rf "$WORK/dav1d"
  # Meson wants a POSIX prefix for an Android host, so install to / under DESTDIR and point the .pc file at $OUT.
  MSYS2_ARG_CONV_EXCL="--prefix=" meson setup "$WORK/dav1d" "$SRC/dav1d-1.5.1" --cross-file "$cross" --prefix=/ --libdir lib \
    --buildtype release --default-library static -Denable_tools=false -Denable_tests=false -Denable_examples=false
  DESTDIR="$(cygpath -m "$OUT")" ninja -C "$WORK/dav1d" install
  sed -i "s|^prefix=.*|prefix=$(cygpath -m "$OUT")|" "$OUT/lib/pkgconfig/dav1d.pc"
}

vpx() { # BSD-3. VP9 encoder only (FFmpeg decodes VP8/VP9 itself), real-time mode for phones.
  rm -rf "$WORK/vpx" && mkdir -p "$WORK/vpx" && cd "$WORK/vpx"
  LD="$CC" AS="$CC" "$SRC/libvpx-1.15.0/configure" --target=arm64-linux-gcc --prefix="$OUT" --disable-shared --enable-static \
    --enable-pic --disable-examples --disable-tools --disable-docs --disable-unit-tests --disable-vp8 \
    --disable-vp9-decoder --enable-realtime-only --disable-webm-io --disable-libyuv --enable-vp9-highbitdepth
  make -j8 && make install
}

ffmpeg() { # LGPL 2.1+. Shared libraries plus the ffmpeg and ffprobe programs, packed as lib*.so to run from the app.
  rm -rf "$WORK/ffmpeg" && mkdir -p "$WORK/ffmpeg" && cd "$WORK/ffmpeg"
  local demux="mov,matroska,avi,mp3,aac,ogg,flac,wav,gif,image2,srt,webvtt,concat,amr,mpegts,image_jpeg_pipe,image_png_pipe,image_webp_pipe,image_bmp_pipe,ffmetadata"
  local dec="h264,hevc,vp8,vp9,libdav1d,mpeg4,h263,aac,aac_latm,mp3float,mp3,opus,vorbis,flac,alac,amrnb,amrwb,pcm_s16le,pcm_s16be,pcm_s24le,pcm_s32le,pcm_f32le,pcm_u8,pcm_alaw,pcm_mulaw,gif,png,mjpeg,webp,bmp,subrip,srt,webvtt,mov_text,ass,h264_mediacodec,hevc_mediacodec"
  local enc="aac,libmp3lame,libopus,flac,pcm_s16le,pcm_s24le,libvpx_vp9,mpeg4,gif,png,mjpeg,h264_mediacodec,hevc_mediacodec,subrip,srt,webvtt,mov_text"
  local mux="mp4,mov,ipod,webm,matroska,mp3,ogg,opus,flac,wav,gif,adts,srt,webvtt,image2,null,s16le"
  local parse="h264,hevc,aac,aac_latm,mpegaudio,vp8,vp9,av1,opus,vorbis,flac,png,mjpeg,gif,webp"
  local filt="scale,crop,transpose,fps,trim,atrim,concat,volume,loudnorm,afade,fade,aresample,setpts,asetpts,atempo,overlay,palettegen,paletteuse,lutyuv,colorlevels,gblur,areverse,reverse,hflip,vflip,pad,highpass,lowpass,afftdn,equalizer,showwaves,showwavespic,showspectrum,showspectrumpic,format,aformat,null,anull,split,asplit,amix,pan,apad,tpad,setsar,setdar,xfade,color,anullsrc,volumedetect,astats,silencedetect,ebur128,hue,colorchannelmixer,rotate,amerge,channelsplit,aevalsrc,select,thumbnail,tile,zoompan,scale2ref,asetrate,alimiter,silenceremove,adelay,aloop,loop,acompressor,showfreqs,drawbox"
  "$SRC/ffmpeg-7.1.1/configure" --prefix="$OUT" --target-os=android --arch=aarch64 --cpu=armv8-a --enable-cross-compile \
    --cc="$TC/clang.exe" --cxx="$TC/clang++.exe" --host-cc=/mingw64/bin/gcc.exe --ar="$AR" --ranlib="$RANLIB" --nm="$NM" --strip="$STRIP" \
    --pkg-config=pkg-config --pkg-config-flags=--static \
    --extra-cflags="--target=$TARGET -O2 -fPIC -I$(cygpath -m "$OUT")/include" \
    --extra-ldflags="--target=$TARGET -L$(cygpath -m "$OUT")/lib -Wl,-z,max-page-size=16384" \
    --disable-gpl --disable-nonfree --enable-shared --disable-static --disable-doc --disable-ffplay \
    --disable-avdevice --disable-postproc --disable-network --disable-debug --enable-pic \
    --disable-everything --enable-jni --enable-mediacodec --enable-libmp3lame --enable-libopus --enable-libvpx --enable-libdav1d \
    --enable-zlib \
    --enable-demuxer=$demux --enable-decoder=$dec --enable-encoder=$enc --enable-muxer=$mux --enable-parser=$parse \
    --enable-filter=$filt --enable-bsfs --enable-protocol=file,pipe,fd
  # Dependency files would hold C:/ paths that MSYS make reads as rules; a one-shot build doesn't need them.
  sed -i 's/^\(CC\|CXX\|AS\)_DEPFLAGS=.*/\1_DEPFLAGS=/' ffbuild/config.mak
  make -j8 && make install
}

case "${1:-all}" in
  all) lame; opus; dav1d; vpx; ffmpeg ;;
  *) "$1" ;;
esac
