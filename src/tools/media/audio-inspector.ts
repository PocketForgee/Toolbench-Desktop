import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { analyse, audioFiles, audioStream, checked, describe, probeAll } from "../_lib/media";

/** mean_volume and max_volume from volumedetect's log. */
export function levels(log: string) {
  const num = (k: string) => {
    const m = new RegExp(`${k}:\\s*(-?[\\d.]+|-inf) dB`).exec(log);
    return m ? (m[1] === "-inf" ? -Infinity : +m[1]!) : null;
  };
  return { mean: num("mean_volume"), max: num("max_volume") };
}

const def: ToolDef<FileJob, FileResult> = {
  id: "audio-inspector",
  name: "Audio Inspector",
  category: "Media",
  template: "file",
  keywords: ["audio info", "bitrate", "sample rate", "audio details", "is it clipping", "mp3 info"],
  io: { in: "audio", out: "text" },
  platforms: ["windows", "android"],
  about:
    "See what's inside a recording: format, length, bitrate, sample rate, channels, tags, and how loud it is on average and at its peak, with a note if it clips or is very quiet.",
  file: { ...audioFiles(["Inspecting", "Inspect"], true), estimate: false },
  async run(input, _o, ctx) {
    const probes = await probeAll(input.files, ctx.signal);
    const parts: string[] = [];
    for (const [i, f] of input.files.entries()) {
      const p = probes[i]!.probe;
      let text = describe(f.name, p);
      if (!p.error && audioStream(p)) {
        const { mean, max } = levels(await analyse(f, "volumedetect", ctx.signal));
        if (mean != null && max != null) {
          text += `\n  Loudness: average ${mean.toFixed(1)} dB, peak ${max.toFixed(1)} dB`;
          if (max >= -0.1) text += "\n  Note: the peaks touch 0 dB, so it may be clipping (distorted).";
          else if (mean < -35) text += "\n  Note: it's very quiet. Normalize Audio can bring it up.";
        }
      }
      parts.push(text);
      input.onFile?.({ index: i, done: i + 1, total: input.files.length, error: null });
    }
    return { outputs: [], errors: [], text: parts.join("\n\n") };
  },
  examples: checked(
    "an MP3 shows 44.1 kHz stereo and its loudness",
    "a silent file shows −inf dB",
    "a picture says it isn't audio",
  ),
};
export default def;
