import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { audioFiles, checked, media, readRef } from "../_lib/media";

const RATE = 11025;
const HOP = 110; // ~10 ms

/** Tempo of 16-bit mono PCM by autocorrelating its onset strength; folded into 70–180 BPM. */
export function tempo(pcm: Int16Array, rate = RATE) {
  const frames = Math.floor(pcm.length / HOP);
  if (frames < 400) throw new ToolError("Too short: give it at least 5 seconds of music.");
  const env = new Float64Array(frames);
  for (let i = 0; i < frames; i++) {
    let e = 0;
    for (let j = i * HOP; j < (i + 1) * HOP; j++) e += (pcm[j]! / 32768) ** 2;
    env[i] = Math.log1p(1000 * e);
  }
  const on = new Float64Array(frames);
  for (let i = 1; i < frames; i++) on[i] = Math.max(0, env[i]! - env[i - 1]!);
  const mean = on.reduce((a, b) => a + b, 0) / frames;
  for (let i = 0; i < frames; i++) on[i]! -= mean;
  const fps = rate / HOP;
  const lag = (bpm: number) => Math.round((60 * fps) / bpm);
  let best = 0;
  let score = -Infinity;
  const ac = (l: number) => {
    let s = 0;
    for (let i = l; i < frames; i++) s += on[i]! * on[i - l]!;
    return s / (frames - l);
  };
  for (let l = lag(200); l <= lag(55); l++) {
    // A real beat also lines up at twice its period: count that a little.
    const s = ac(l) + 0.5 * ac(2 * l);
    if (s > score) [score, best] = [s, l];
  }
  if (!best || score <= 0) throw new ToolError("No steady beat found.");
  // Parabolic interpolation around the peak for sub-frame precision.
  const [a, b, c] = [ac(best - 1), ac(best), ac(best + 1)];
  const shift = (a - c) / (2 * (a - 2 * b + c)) || 0;
  let bpm = (60 * fps) / (best + Math.max(-0.5, Math.min(0.5, shift)));
  while (bpm < 70) bpm *= 2;
  while (bpm > 180) bpm /= 2;
  return Math.round(bpm * 10) / 10;
}

const def: ToolDef<FileJob, FileResult> = {
  id: "bpm-detector",
  name: "BPM Detector",
  category: "Media",
  template: "file",
  keywords: ["bpm", "tempo finder", "beats per minute", "song tempo", "dj bpm"],
  io: { in: "audio", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Find a song's tempo in beats per minute from its first two minutes. Works best on music with a clear beat; it may say half or double for some songs, so trust your ear too.",
  file: { ...audioFiles(["Listening", "Find BPM"], true), estimate: false },
  async run(input, _o, ctx) {
    const lines: string[] = [];
    for (const [i, f] of input.files.entries()) {
      try {
        const r = await media(
          { files: [f] },
          {
            args: [
              "-t",
              "120",
              "-i",
              "{in}",
              "-map",
              "0:a:0",
              "-ac",
              "1",
              "-ar",
              String(RATE),
              "-c:a",
              "pcm_s16le",
              "-f",
              "s16le",
              "{out}",
            ],
            out: "{stem}.pcm",
          },
          ctx.signal,
        );
        const o = r.outputs[0];
        if (!o) throw new ToolError(r.errors[0]?.[1] ?? "Couldn't read the sound.");
        const b = await readRef(o);
        const bpm = tempo(new Int16Array(b.buffer, b.byteOffset, b.byteLength >> 1));
        lines.push(`${f.name}: ${bpm} BPM (half ${Math.round(bpm / 2)}, double ${Math.round(bpm * 2)})`);
      } catch (e) {
        if (ctx.signal.aborted) throw e;
        lines.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
      input.onFile?.({ index: i, done: i + 1, total: input.files.length, error: null });
    }
    return { outputs: [], errors: [], text: lines.join("\n") };
  },
  examples: checked("a 120 BPM click track reads 120", "a 3 s clip is too short", "silence finds no beat"),
};
export default def;
