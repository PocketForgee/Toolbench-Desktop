import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { FORMAT_FIELD, audioFiles, audioJob, checked, done, perFile } from "../_lib/media";

type Opt = { to: "mono" | "stereo" | "left" | "right" | "swap"; format: string };

const MODES: Record<Opt["to"], [string, string]> = {
  mono: ["pan=mono|c0=0.5*c0+0.5*c1", "mono"],
  stereo: ["pan=stereo|c0=c0|c1=c0", "stereo"],
  left: ["pan=mono|c0=c0", "left"],
  right: ["pan=mono|c0=c1", "right"],
  swap: ["pan=stereo|c0=c1|c1=c0", "swapped"],
};

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "stereo-mono",
  name: "Stereo ↔ Mono",
  category: "Media",
  template: "file",
  keywords: ["stereo to mono", "mono to stereo", "left channel only", "swap channels", "one earbud"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Mix stereo down to mono (for one earbud or a phone speaker), spread mono to both sides, keep one channel when a mic recorded only on the left, or swap left and right.",
  file: audioFiles(["Converting", "Convert"], true),
  options: {
    defaults: { to: "mono", format: "same" },
    fields: [
      {
        key: "to",
        label: "Make",
        type: "select",
        choices: [
          ["mono", "Mono (both sides mixed)"],
          ["stereo", "Stereo from mono"],
          ["left", "Left channel only"],
          ["right", "Right channel only"],
          ["swap", "Swap left and right"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    const [fx, tag] = MODES[o.to] ?? MODES.mono;
    return done(await perFile(input, ctx.signal, (f) => [audioJob(f, o.format, tag, [fx])]));
  },
  examples: checked(
    "stereo song to 1 channel",
    "mono to stereo copies the one channel to both",
    "a video without sound is refused",
  ),
};
export default def;
