import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { audioFiles, checked, done, perFile } from "../_lib/media";

type Opt = { color: string; scale: "log" | "lin"; legend: boolean };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "audio-spectrogram",
  name: "Audio Spectrogram",
  category: "Media",
  template: "file",
  keywords: ["spectrogram", "frequency picture", "fake flac check", "audio analysis", "see frequencies"],
  io: { in: "audio", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Picture a recording's frequencies over time: hums show as lines, birdsong as streaks, and an MP3 passed off as FLAC gives itself away with a hard cut near 16 kHz.",
  file: audioFiles(["Drawing", "Draw spectrogram"], true),
  options: {
    defaults: { color: "intensity", scale: "log", legend: true },
    fields: [
      {
        key: "color",
        label: "Colours",
        type: "chips",
        choices: [
          ["intensity", "Heat"],
          ["viridis", "Viridis"],
          ["magma", "Magma"],
          ["channel", "Plain"],
        ],
      },
      {
        key: "scale",
        label: "Loudness scale",
        type: "segmented",
        choices: [
          ["log", "Log (detail)"],
          ["lin", "Linear"],
        ],
      },
      { key: "legend", label: "Show axes and scale", type: "toggle" },
    ],
  },
  async run(input, o, ctx) {
    const color = ["intensity", "viridis", "magma", "channel"].includes(o.color) ? o.color : "intensity";
    const graph = `[0:a:0]showspectrumpic=s=1200x512:mode=combined:color=${color}:scale=${o.scale === "lin" ? "lin" : "log"}:legend=${o.legend ? 1 : 0}`;
    return done(
      await perFile(input, ctx.signal, () => [
        { args: ["-i", "{in}", "-filter_complex", graph, "-frames:v", "1", "{out}"], out: "{stem}-spectrogram.png" },
      ]),
    );
  },
  examples: checked("a 440 Hz tone shows one line", "legend off gives the bare picture", "a photo is refused"),
};
export default def;
