import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import {
  AUDIO_CHOICES,
  AUDIO_FORMATS,
  audioFiles,
  audioStream,
  checked,
  done,
  media,
  probeAll,
  seconds,
  type AudioFormat,
} from "../_lib/media";

type Opt = { gap: number; format: AudioFormat };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "audio-joiner",
  name: "Audio Joiner",
  category: "Media",
  template: "file",
  keywords: ["join audio", "merge mp3", "combine songs", "audio merger", "join voice notes"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Join recordings into one file, in the order you set: voice notes into one message, songs into a mix, chapters into an audiobook. Different formats and sample rates can be mixed.",
  file: { ...audioFiles(["Joining", "Join"], true), ordered: true },
  options: {
    defaults: { gap: 0, format: "mp3" },
    fields: [
      { key: "gap", label: "Silence between (s)", type: "slider", min: 0, max: 5, step: 0.5 },
      { key: "format", label: "Save as", type: "select", choices: AUDIO_CHOICES },
    ],
  },
  async run(input, o, ctx) {
    const n = input.files.length;
    if (n < 2) throw new ToolError("Pick at least two recordings.");
    const probes = await probeAll(input.files, ctx.signal);
    const bad = probes.findIndex((p) => p.probe.error || !audioStream(p.probe));
    if (bad >= 0) throw new ToolError(`${input.files[bad]!.name}: no sound this can read.`);
    const gap = Math.max(0, Math.min(5, +o.gap || 0));
    const F = AUDIO_FORMATS[o.format] ?? AUDIO_FORMATS.mp3;
    const parts = input.files.map(
      (_, i) =>
        `[${i}:a:0]aformat=sample_rates=48000:channel_layouts=stereo${gap && i < n - 1 ? `,apad=pad_dur=${gap}` : ""}[a${i}]`,
    );
    const graph = `${parts.join(";")};${input.files.map((_, i) => `[a${i}]`).join("")}concat=n=${n}:v=0:a=1[a]`;
    const args = [
      ...input.files.flatMap((_, i) => ["-i", `{in${i}}`]),
      "-filter_complex",
      graph,
      "-map",
      "[a]",
      ...F.args,
      "{out}",
    ];
    const total = probes.reduce((s, p) => s + seconds(p.probe), 0) + gap * (n - 1);
    return done(await media(input, { args, out: `joined.${F.ext}`, each: false, duration: total }, ctx.signal));
  },
  examples: checked("a 5 s and a 12 s file make 17 s", "1 s gaps add a second between each", "one file is refused"),
};
export default def;
