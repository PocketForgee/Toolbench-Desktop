import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { FORMAT_FIELD, audioFiles, audioJob, checked, done, perFile, seconds } from "../_lib/media";

type Opt = { fadeIn: number; fadeOut: number; curve: string; format: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "audio-fade-in-out",
  name: "Audio Fade In / Out",
  category: "Media",
  template: "file",
  keywords: ["fade in", "fade out", "smooth ending", "song fade", "audio transition"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Let a song or recording rise gently from silence at the start and sink away at the end, instead of starting or stopping abruptly.",
  file: audioFiles(["Fading", "Add fades"], true),
  options: {
    defaults: { fadeIn: 3, fadeOut: 5, curve: "tri", format: "same" },
    fields: [
      { key: "fadeIn", label: "Fade in (seconds)", type: "number", min: 0, max: 60, step: 0.5, unit: "s" },
      { key: "fadeOut", label: "Fade out (seconds)", type: "number", min: 0, max: 60, step: 0.5, unit: "s" },
      {
        key: "curve",
        label: "Shape",
        type: "segmented",
        choices: [
          ["tri", "Even"],
          ["qsin", "Gentle"],
          ["exp", "Late"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    const fin = Math.max(0, +o.fadeIn || 0);
    const fout = Math.max(0, +o.fadeOut || 0);
    if (!fin && !fout) throw new ToolError("Set a fade in, a fade out, or both.");
    return done(
      await perFile(input, ctx.signal, (f, p) => {
        const len = seconds(p);
        if (fin + fout > len) throw new ToolError(`The fades add up to more than the ${len.toFixed(1)} s recording.`);
        const curve = ["tri", "qsin", "exp"].includes(o.curve) ? o.curve : "tri";
        const fx = [
          ...(fin ? [`afade=t=in:d=${fin}:curve=${curve}`] : []),
          ...(fout ? [`afade=t=out:st=${(len - fout).toFixed(3)}:d=${fout}:curve=${curve}`] : []),
        ];
        return [audioJob(f, o.format, "faded", fx)];
      }),
    );
  },
  examples: checked(
    "3 s in and 5 s out on a song",
    "fades longer than the file are refused",
    "both fades at 0 is refused",
  ),
};
export default def;
