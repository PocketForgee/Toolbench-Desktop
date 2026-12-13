# FFmpeg for Ultimate Tool Kit (Android arm64)

FFmpeg 7.1.1 under the **LGPL 2.1 or later**: configured with `--disable-gpl --disable-nonfree`, and with no x264, x265, rubberband, FreeType or HarfBuzz. Shared libraries, plus FFmpeg's own `ffmpeg` and `ffprobe` programs. The app runs those programs as child processes (`crates/engine/src/media.rs`); it doesn't link FFmpeg into its own code.

`build-android.sh` (in this folder) rebuilds everything from source in MSYS2 with NDK r27.0, API 26.

## Sources

Used unchanged:

| Part | Version | Licence | Source |
|---|---|---|---|
| FFmpeg | 7.1.1 | LGPL 2.1+ | https://ffmpeg.org/releases/ffmpeg-7.1.1.tar.xz |
| LAME (MP3 encoder) | 3.100 | LGPL 2+ | https://downloads.sourceforge.net/project/lame/lame/3.100/lame-3.100.tar.gz |
| Opus | 1.5.2 | BSD-3 | https://downloads.xiph.org/releases/opus/opus-1.5.2.tar.gz |
| dav1d (AV1 decoder) | 1.5.1 | BSD-2 | https://code.videolan.org/videolan/dav1d/-/archive/1.5.1/dav1d-1.5.1.tar.gz |
| libvpx (VP9 encoder) | 1.15.0 | BSD-3 | https://github.com/webmproject/libvpx/archive/refs/tags/v1.15.0.tar.gz |

**Source offer:** for three years from each release, the exact source of these parts and the build script are available from the app's publisher on request, at no charge beyond the cost of copying. Users may replace the FFmpeg libraries in an installed app with their own LGPL build of the same interface.

## Sizes, arm64, uncompressed

| File | Bytes |
|---|---|
| libavcodec.so | 8,362,584 |
| libavformat.so | 889,600 |
| libavfilter.so | 900,920 |
| libswscale.so | 755,848 |
| libavutil.so | 719,240 |
| libswresample.so | 99,232 |
| libffmpeg.so (the `ffmpeg` program) | 312,784 |
| libffprobe.so (the `ffprobe` program) | 229,104 |
| **Total** | **12,269,312 (11.7 MiB)** |

## Enabled components

- **Demuxers:** mov/mp4/m4a/3gp, matroska/webm, avi, mp3, aac, ogg, flac, wav, gif, image2, jpeg/png/webp/bmp pipes, srt, webvtt, concat (and ffconcat lists), ffmetadata, amr, mpegts.
- **Decoders:** h264, hevc, vp8, vp9, AV1 (libdav1d), mpeg4, h263, aac, aac_latm, mp3, opus, vorbis, flac, alac, amr-nb/wb, PCM (s16/s24/s32/f32/u8/alaw/mulaw), gif, png, mjpeg, webp, bmp, srt/subrip, webvtt, mov_text, ass, plus h264/hevc MediaCodec.
- **Encoders:** aac, MP3 (libmp3lame), Opus (libopus), flac, pcm_s16le, pcm_s24le, VP9 (libvpx), mpeg4, gif, png, mjpeg, srt/subrip, webvtt, mov_text, plus **h264_mediacodec** and hevc_mediacodec (the NDK MediaCodec API; no JVM needed in a separate process).
- **Muxers:** mp4, mov, ipod (m4a), webm, matroska, mp3, ogg, opus, flac, wav, gif, adts, srt, webvtt, image2, null, s16le (raw PCM for the BPM detector).
- **Filters:** scale, crop, pad, transpose, rotate, hflip, vflip, fps, trim, atrim, concat, setpts, asetpts, atempo, volume, loudnorm, ebur128, volumedetect, astats, silencedetect, afade, fade, xfade, aresample, aformat, format, amix, amerge, pan, channelsplit, apad, tpad, highpass, lowpass, equalizer, afftdn, areverse, reverse, overlay, palettegen, paletteuse, hue, lutyuv, colorlevels, colorchannelmixer, gblur, showwaves, showwavespic, showspectrum, showspectrumpic, setsar, setdar, select, thumbnail, tile, zoompan, scale2ref, color, anullsrc, aevalsrc, split, asplit, null, anull, asetrate, alimiter, silenceremove, adelay, aloop, loop, acompressor, showfreqs, drawbox. All bitstream filters are on.
- **Protocols:** file, pipe. No network.

## Left out, and what the app does instead

- **Text on video (drawtext):** FFmpeg 7.1 needs HarfBuzz and FreeType for this. Text is instead drawn by the app's web view as a PNG and overlaid, which also handles Indic and other complex scripts.
- **eq and boxblur:** GPL. Brightness, contrast and saturation use `hue`, `lutyuv` and `colorlevels`, and blur uses `gblur`.
- **Software H.264:** no LGPL encoder exists. MediaCodec is tried first; if the phone refuses, MPEG-4 Part 2 is the software fallback, and the screen says which ran.
- **x86_64:** not built. The test APKs are arm64-only. Run the script with an x86_64 target when the emulator ABI is needed.
