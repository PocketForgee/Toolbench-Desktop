# Phase 8 · Media

**Goal:** audio and video tools on a small LGPL FFmpeg. Hardware encoding goes through MediaCodec, and long clips process without overheating the phone.

**Tools:** 65, listed in `tools/phase-08.json` (Media group). Includes the Subtitle Editor and Photo Slideshow Maker studios, Guitar & Chromatic Tuner, Sound Level Meter, and Mic/Speaker/Webcam Test.
**Depends on:** phase 2 (jobs), phase 5 (images for thumbnails and slideshows) · **Size:** 8–10 sessions

## Prompt

```
Start (or continue) phase 8 of Ultimate Tool Kit. Read context/PROGRESS.md, build-plan/00-RULES.md, DESIGN.md, build-plan/PHASE-08.md and context/LOG.md, then open context/TOOLS.md at "Phase 8". Do the FFmpeg build step first and stop for my review of its size and licence report. Then the next ~12 tools per session. Update context/LOG.md at the end.
```

## Step 0: FFmpeg for Android (review gate before any tool)

- **Build FFmpeg 7.x** for arm64-v8a and x86_64 with the NDK.
  - Configure with `--disable-everything --enable-shared --disable-gpl --disable-nonfree --enable-jni --enable-mediacodec`.
  - Then enable only:
    - **Demuxers:** mov/mp4, matroska/webm, avi, mp3, aac, ogg, flac, wav, gif, image2, srt, webvtt.
    - **Decoders:** h264, hevc, vp8, vp9, av1 (`libdav1d`), aac, mp3, opus, vorbis, flac, pcm_*, gif, png, mjpeg; plus h264/hevc MediaCodec decoders.
    - **Encoders:** aac, libmp3lame, libopus, flac, pcm, libvpx-vp9, gif, png, mjpeg, **h264_mediacodec**, hevc_mediacodec.
    - **Muxers:** mp4, webm, matroska, mp3, ogg, flac, wav, gif, adts, srt, webvtt.
    - **Filters:** scale, crop, transpose, fps, trim, atrim, concat, volume, loudnorm, afade, aresample, setpts, atempo, overlay, drawtext (font: bundled Inter), subtitles (libass only if its size is under 1 MB, else drawtext-based burn-in), palettegen, paletteuse, eq, areverse, reverse, hflip, vflip, pad, highpass, lowpass, afftdn, equalizer, showwaves.
- **Licence:** LGPL only, shared `.so`, with the source offer and the build script committed in `third_party/ffmpeg/`. No x264/x265 and no rubberband: pitch and tempo use our own Rust code or `atempo`.
- **Bindings:** `ffmpeg-next` in `crates/engine/media`.
  - The job runner reports progress from `out_time` against the duration, and cancel stops cleanly with the partial file deleted.
  - Every encode tries MediaCodec first and falls back to software, and the screen says which one ran.
- **Report to the user before building tools:** `.so` size per ABI, the exact configure line, and the codec list.

## Batch order

1. **Inspect:** audio inspector, video metadata, spectrogram, waveform viewer, BPM detector.
2. **Audio:** trim, join, split, convert (MP3/M4A/OGG/FLAC/WAV), volume, normalize (`loudnorm` two-pass), fade, speed, reverse, equalizer, noise reduction (`afftdn`), vocal remover (phase-cancel, with its limits stated), ringtone maker (saves to the Ringtones collection via MediaStore), ID3 tags and album art.
3. **Video basics:** trim, split, merge, crop, resize, rotate/flip, speed, reverse, colour and brightness, convert WebM ↔ MP4, compress video, compress to target size (two-pass bitrate maths), vertical 9:16, remove audio, extract audio, video to MP3.
4. **Video and images:** video to GIF (palette, with size estimate), GIF compressor, GIF to MP4, frame extractor, thumbnails, thumbnail maker, watermark, text and titles, add music, burn subtitles, photo slideshow maker (studio), audio visualizer video.
5. **Subtitles:** SRT ↔ VTT, time shifter, Subtitle Editor (studio: waveform timeline, edit cues, preview over video).
6. **Live audio/sensors** (Kotlin plugin, `RECORD_AUDIO` asked only when the tool opens): tuner (YIN pitch detection in Rust), sound level meter (dB SPL, uncalibrated: say so), mic/speaker/camera test.

## Tests

- **Fixtures** (`fixtures/media/`, small clips made by a script):
  - h264/hevc/vp9/av1 video with aac/opus audio;
  - variable frame rate; rotated phone video (rotation metadata); audio-only; silent; 1-frame; corrupt; and a 0-byte file.
- **Every output is checked by `ffprobe` from the engine:** codec, duration (±1 frame), resolution and stream count are as expected.
- **Thermal and time:** 1 min 1080p → 720p compress on the real phone. Report the time, the encoder used, and the battery temperature before and after (`dumpsys battery`).

## Gate (adds to 00-RULES §7)

- [ ] The FFmpeg size and licence report has been approved by the user.
- [ ] All 65 are ticked.
- [ ] The total download is still ≤ 45 MB (raised from 32 MB on 2026-12-14). If it is not, stop and propose cuts to the user.
- [ ] Cancelling mid-encode leaves no partial file and no stuck job.
