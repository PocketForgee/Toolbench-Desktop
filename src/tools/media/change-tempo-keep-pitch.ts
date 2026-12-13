import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { FORMAT_FIELD, atempo, audioFiles, audioJob, checked, done, perFile } from "../_lib/media";

type Opt = { from: number; to: number; format: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "change-tempo-keep-pitch",
  name: "Change Tempo (Keep Pitch)",
  category: "Media",
  template: "file",
  keywords: ["change bpm", "tempo changer", "practice slower", "time stretch", "same key different speed"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Change a song's tempo without changing its key: type its BPM and the BPM you want, say 120 to 100 to practise along. Big changes sound smeared; that's the method's limit.",
  file: audioFiles(["Stretching", "Change tempo"], true),
  options: {
    defaults: { from: 120, to: 100, format: "same" },
    fields: [
      { key: "from", label: "Song's tempo now (BPM)", type: "number", min: 20, max: 300, unit: "BPM" },
      { key: "to", label: "Tempo you want (BPM)", type: "number", min: 20, max: 300, unit: "BPM" },
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    const r = +o.to / +o.from;
    if (!(r >= 0.25 && r <= 4)) throw new ToolError("Both tempos must be set, and within 4× of each other.");
    return done(await perFile(input, ctx.signal, (f) => [audioJob(f, o.format, `${Math.round(+o.to)}bpm`, atempo(r))]));
  },
  examples: checked(
    "120 → 100 BPM makes a 6 s clip 7.2 s",
    "the same tempo leaves the length alone",
    "tempos 5× apart are refused",
  ),
};
export default def;
