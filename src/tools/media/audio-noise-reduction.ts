import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { FORMAT_FIELD, audioFiles, audioJob, checked, done, perFile } from "../_lib/media";

type Opt = { strength: "light" | "medium" | "strong"; rumble: boolean; format: string };

const NR = { light: 10, medium: 20, strong: 35 } as const;

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "audio-noise-reduction",
  name: "Audio Noise Reduction",
  category: "Media",
  template: "file",
  keywords: ["remove background noise", "reduce hiss", "clean audio", "denoise voice", "fan noise"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Quieten steady background noise in voice recordings: hiss, fan, AC hum, traffic rumble. It learns the noise as the recording plays. Sudden noises like dogs or doors can't be removed, and strong settings can make a voice sound watery.",
  file: audioFiles(["Cleaning", "Reduce noise"], true),
  options: {
    defaults: { strength: "medium", rumble: true, format: "same" },
    fields: [
      {
        key: "strength",
        label: "Strength",
        type: "segmented",
        choices: [
          ["light", "Light"],
          ["medium", "Medium"],
          ["strong", "Strong"],
        ],
      },
      { key: "rumble", label: "Cut low rumble (below 80 Hz)", type: "toggle" },
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    const fx = [...(o.rumble ? ["highpass=f=80"] : []), `afftdn=nr=${NR[o.strength] ?? 20}:nf=-30:tn=1`];
    return done(await perFile(input, ctx.signal, (f) => [audioJob(f, o.format, "clean", fx)]));
  },
  examples: checked(
    "a voice over hiss comes out quieter in the gaps",
    "light keeps the voice most natural",
    "a document is refused",
  ),
};
export default def;
