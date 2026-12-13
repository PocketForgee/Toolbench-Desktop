// Media tools end to end: their real FFmpeg arguments run by the developer's ffmpeg (tests/media-harness.ts),
// and every output checked with ffprobe: codec, duration, size, channels. Skipped when ffmpeg isn't installed.
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FileJob, FileRef, FileResult, RunContext, ToolDef } from "../src/core/types";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fakeJob, ff, fixtures, hasFfmpeg, probe, root, writeCache } from "./media-harness";

vi.mock("../src/core/jobs", async (orig) => ({
  ...(await orig<typeof import("../src/core/jobs")>()),
  needsApp: () => undefined,
  runJob: (tool: string, job: { files: FileRef[] }, opts: Record<string, unknown>) => fakeJob(tool, job, opts),
}));
vi.mock("@tauri-apps/api/core", () => ({
  Channel: class {},
  convertFileSrc: (p: string) => p,
  invoke: async (cmd: string, a: unknown, o?: { headers: { name: string } }) => {
    if (cmd === "write_cache") return writeCache(o!.headers.name, a as Uint8Array);
    if (cmd === "read_range") {
      const r = a as { src: { path: string }; offset: number; len: number };
      return readFileSync(r.src.path).subarray(r.offset, r.offset + r.len).buffer;
    }
    throw new Error(`no fake for ${cmd}`);
  },
}));
// Text pictures come from the web view's canvas; here a solid block of the size asked for stands in.
vi.mock("../src/tools/_lib/text-image", () => ({
  textPng: async (_t: string, s: { fixed?: { w: number; h: number } }) => {
    const [w, h] = s.fixed ? [s.fixed.w, s.fixed.h] : [120, 40];
    const p = join(root, `text-${w}x${h}-${Math.random()}.png`);
    ff(["-f", "lavfi", "-i", `color=c=red:s=${w}x${h}`, "-frames:v", "1", p]);
    return { png: new Uint8Array(readFileSync(p)), w, h };
  },
}));

type Def = ToolDef<FileJob, FileResult, Record<string, unknown>>;
const tool = async (id: string) => {
  const mods = import.meta.glob<{ default: Def }>("../src/tools/media/*.ts");
  return (await mods[`../src/tools/media/${id}.ts`]!()).default;
};
async function run(id: string, files: FileRef[], opts: Record<string, unknown> = {}) {
  const def = await tool(id);
  return def.run({ files }, { ...def.options?.defaults, ...opts }, {
    signal: new AbortController().signal,
  } as RunContext);
}
const dur = (p: string) => +(probe(p).format.duration ?? 0);
const audio = (p: string) => probe(p).streams.find((s) => s.codec_type === "audio")!;
const video = (p: string) => probe(p).streams.find((s) => s.codec_type === "video")!;

let F: ReturnType<typeof fixtures>;

describe.skipIf(!hasFfmpeg)("media tools", () => {
  beforeAll(() => {
    F = fixtures();
  }, 60_000);

  it("trims, fades, changes volume and speed", async () => {
    let r = await run("audio-trimmer", [F.tone], { start: "1", end: "3.5" });
    expect(r.outputs[0]!.name).toBe("tone-trimmed.mp3");
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(2.5, 0);
    await expect(run("audio-trimmer", [F.tone], { start: "4", end: "2" })).rejects.toThrow("after the start");
    r = await run("audio-fade-in-out", [F.tone], { fadeIn: 1, fadeOut: 1, format: "wav" });
    expect(audio(r.outputs[0]!.path).codec_name).toBe("pcm_s16le");
    await expect(run("audio-fade-in-out", [F.tone], { fadeIn: 4, fadeOut: 4 })).rejects.toThrow("more than");
    r = await run("change-audio-volume", [F.tone], { db: -6 });
    expect(r.outputs[0]!.name).toBe("tone--6dB.mp3");
    r = await run("change-audio-speed", [F.tone], { speed: 2 });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(2.5, 0);
    r = await run("change-audio-speed", [F.tone], { speed: 0.25, pitch: "follow", format: "m4a" });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(20, 0);
    r = await run("change-tempo-keep-pitch", [F.tone], { from: 120, to: 100 });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(6, 0);
    r = await run("pitch-shifter", [F.tone], { semitones: 12 });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(5, 0);
    r = await run("reverse-audio", [F.tone]);
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(5, 0);
  }, 120_000);

  it("normalizes in two passes, converts channels and formats", async () => {
    let r = await run("normalize-audio", [F.tone], { target: -16 });
    expect(r.outputs).toHaveLength(1);
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(5, 0);
    r = await run("stereo-mono", [F.tone], { to: "mono" });
    expect(audio(r.outputs[0]!.path).channels).toBe(1);
    r = await run("audio-to-wav-converter", [F.tone], { rate: "16000", mono: true });
    const a = audio(r.outputs[0]!.path);
    expect([a.codec_name, a.sample_rate, a.channels]).toEqual(["pcm_s16le", "16000", 1]);
    for (const [to, codec] of [
      ["mp3", "mp3"],
      ["m4a", "aac"],
      ["ogg", "opus"],
      ["flac", "flac"],
    ] as const) {
      r = await run("audio-converter-mp3-m4a-ogg-flac", [F.beat], { to });
      expect(audio(r.outputs[0]!.path).codec_name).toBe(codec);
    }
  }, 120_000);

  it("takes sound out of videos, equalizes, cleans and removes vocals", async () => {
    let r = await run("extract-audio-from-video", [F.clip]);
    expect(r.outputs[0]!.name).toBe("clip.m4a");
    expect(audio(r.outputs[0]!.path).codec_name).toBe("aac");
    r = await run("video-to-mp3", [F.clip]);
    expect(audio(r.outputs[0]!.path).codec_name).toBe("mp3");
    await expect(run("video-to-mp3", [F.gif])).rejects.toThrow("no sound");
    r = await run("audio-equalizer", [F.tone], { preset: "voice" });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(5, 0);
    r = await run("audio-noise-reduction", [F.tone]);
    expect(r.outputs).toHaveLength(1);
    r = await run("vocal-remover-karaoke", [F.tone]);
    expect(audio(r.outputs[0]!.path).channels).toBe(2);
    await expect(run("vocal-remover-karaoke", [F.beat])).rejects.toThrow("mono");
  }, 120_000);

  it("cuts, crops, resizes, compresses, rotates and changes video speed", async () => {
    let r = await run("trim-video", [F.clip], { start: "0:01", end: "0:02", exact: true });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(1, 0);
    r = await run("trim-video", [F.clip], { start: "0:01" });
    expect(r.outputs[0]!.name).toBe("clip-trimmed.mp4");
    r = await run("crop-video", [F.clip], { ratio: "1:1" });
    expect([video(r.outputs[0]!.path).width, video(r.outputs[0]!.path).height]).toEqual([240, 240]);
    r = await run("resize-video", [F.wide], { height: 240 });
    expect([video(r.outputs[0]!.path).width, video(r.outputs[0]!.path).height]).toEqual([426, 240]);
    r = await run("compress-video", [F.wide], { level: "strong", maxSide: 320 });
    expect(video(r.outputs[0]!.path).width).toBe(320);
    r = await run("compress-video-to-target-size", [F.wide], { mb: 8 });
    expect(r.outputs[0]!.size).toBeLessThan(8 * 1024 * 1024);
    r = await run("remove-audio-from-video", [F.clip]);
    expect(probe(r.outputs[0]!.path).streams.map((s) => s.codec_type)).toEqual(["video"]);
    r = await run("rotate-flip-video", [F.clip], { turn: "cw" });
    expect([video(r.outputs[0]!.path).width, video(r.outputs[0]!.path).height]).toEqual([240, 320]);
    r = await run("change-video-speed", [F.clip], { speed: 2 });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(1.5, 0);
    r = await run("reverse-video", [F.clip], { sound: "reverse" });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(3, 0);
    r = await run("video-color-and-brightness", [F.clip], { saturation: -100 });
    expect(r.outputs).toHaveLength(1);
    await expect(
      run("video-color-and-brightness", [F.clip], { brightness: 0, contrast: 0, saturation: 0, warmth: 0 }),
    ).rejects.toThrow("Move a slider");
  }, 240_000);

  it("converts, makes vertical, GIFs, frames and thumbnails", async () => {
    let r = await run("video-converter-webm-mp4", [F.clip], { to: "webm" });
    expect(video(r.outputs[0]!.path).codec_name).toBe("vp9");
    r = await run("video-to-vertical-9-16", [F.wide], { size: 720 });
    expect([video(r.outputs[0]!.path).width, video(r.outputs[0]!.path).height]).toEqual([720, 1280]);
    r = await run("video-to-gif", [F.clip], { length: 2, rate: 10, width: 240 });
    expect(video(r.outputs[0]!.path).codec_name).toBe("gif");
    r = await run("gif-compressor", [F.gif], { colors: 32, scale: 50 });
    expect(video(r.outputs[0]!.path).width).toBe(100);
    r = await run("gif-to-mp4", [F.gif], { loops: 3 });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(6, 0);
    r = await run("images-to-gif", [F.a, F.b], { seconds: 1, width: 320 });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(2, 0);
    await expect(run("images-to-gif", [F.a])).rejects.toThrow("two");
    r = await run("video-frame-extractor", [F.clip], { every: 1 });
    expect(r.outputs.length).toBe(3);
    r = await run("video-thumbnails", [F.clip], { grid: "3x3", width: 1200 });
    expect(video(r.outputs[0]!.path).width).toBeGreaterThan(1000);
    r = await run("video-thumbnail-maker", [F.clip], { at: "0:01", size: "youtube" });
    expect([video(r.outputs[0]!.path).width, video(r.outputs[0]!.path).height]).toEqual([1280, 720]);
  }, 240_000);

  it("merges, splits and adds music", async () => {
    let r = await run("merge-videos", [F.clip, F.wide], { size: "first" });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(5, 0);
    expect(video(r.outputs[0]!.path).height).toBe(240);
    r = await run("split-video", [F.clip], { by: "parts", parts: 3 });
    expect(r.outputs.map((o) => o.name)).toEqual(["clip-part01.mp4", "clip-part02.mp4", "clip-part03.mp4"]);
    r = await run("add-music-to-video", [F.clip, F.tone], { mix: "under" });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(3, 0);
    await expect(run("add-music-to-video", [F.clip])).rejects.toThrow("two files");
  }, 240_000);

  it("inspects, draws and finds the tempo", async () => {
    let r = await run("audio-inspector", [F.tone]);
    expect(r.text).toMatch(/Loudness: average -?\d/);
    r = await run("video-metadata", [F.clip]);
    expect(r.text).toContain("320×240");
    r = await run("waveform-viewer", [F.tone], { size: "1200x600" });
    expect([video(r.outputs[0]!.path).width, video(r.outputs[0]!.path).height]).toEqual([1200, 600]);
    r = await run("audio-spectrogram", [F.tone], { legend: false });
    expect(video(r.outputs[0]!.path).codec_name).toBe("png");
    r = await run("bpm-detector", [F.beat]);
    expect(r.text).toMatch(/: 120(\.\d)? BPM/);
  }, 120_000);

  it("removes silence, joins, splits, makes ringtones and edits tags", async () => {
    let r = await run("remove-silence", [F.gappy], { pause: 0.3 });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(3.9, 1);
    r = await run("audio-joiner", [F.tone, F.beat], { gap: 1, format: "m4a" });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(18, 0);
    r = await run("audio-splitter", [F.beat], { by: "parts", parts: 3, format: "wav" });
    expect(r.outputs.map((o) => Math.round(dur(o.path)))).toEqual([4, 4, 4]);
    r = await run("ringtone-maker", [F.beat], { start: "0:01", length: 5, to: "iphone" });
    expect(r.outputs[0]!.name).toBe("beat-ringtone.m4r");
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(5, 0);
    r = await run("id3-tag-and-album-art-editor", [F.tone, F.a], { title: "Sine = 440; #1", artist: "Test" });
    const p = probe(r.outputs[0]!.path);
    expect(p.format.tags?.title).toBe("Sine = 440; #1");
    expect(p.streams.some((s) => s.disposition?.attached_pic)).toBe(true);
    await expect(run("id3-tag-and-album-art-editor", [F.beat, F.a])).rejects.toThrow("MP3, M4A and FLAC");
  }, 120_000);

  it("watermarks, titles, burns subtitles, makes slideshows and visualizers", async () => {
    let r = await run("video-watermark", [F.clip, F.a], { kind: "logo", place: "tr" });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(3, 0);
    r = await run("video-watermark", [F.clip], { kind: "text", text: "@me" });
    expect(r.outputs).toHaveLength(1);
    r = await run("add-text-and-titles-to-video", [F.clip], { text: "Hello", from: "0:00", to: "0:02" });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(3, 0);
    const srt = join(root, "clip.srt");
    writeFileSync(srt, "1\n00:00:00,500 --> 00:00:01,500\n<i>Hi</i>\n\n2\n00:00:02,000 --> 00:00:02,800\nBye\n");
    const subs = { name: "clip.srt", size: readFileSync(srt).length, mime: "", path: srt };
    r = await run("burn-subtitles-into-video", [F.clip, subs]);
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(3, 0);
    r = await run("photo-slideshow-maker", [F.a, F.b, F.tone], { seconds: 3, shape: "1:1" });
    expect(dur(r.outputs[0]!.path)).toBeCloseTo(5.2, 0);
    expect(
      probe(r.outputs[0]!.path)
        .streams.map((s) => s.codec_type)
        .sort(),
    ).toEqual(["audio", "video"]);
    r = await run("audio-visualizer-video", [F.tone], { style: "bars", shape: "16:9" });
    expect([video(r.outputs[0]!.path).width, dur(r.outputs[0]!.path) | 0]).toEqual([1280, 5]);
    r = await run("audio-visualizer-video", [F.tone, F.b], { style: "wave" });
    expect(video(r.outputs[0]!.path).width).toBe(1080);
  }, 240_000);
});
