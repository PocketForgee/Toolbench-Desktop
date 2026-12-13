import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { FORMAT_FIELD, audioFiles, audioJob, checked, done, parseTime, perFile, seconds } from "../_lib/media";

type Opt = { start: string; end: string; fade: boolean; format: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "audio-trimmer",
  name: "Audio Trimmer",
  category: "Media",
  template: "file",
  keywords: ["cut audio", "trim mp3", "shorten song", "audio cutter", "clip recording"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Keep only part of a recording or song: type where it should start and end. A short fade at both cuts avoids clicks.",
  file: audioFiles(["Cutting", "Trim"], true),
  options: {
    defaults: { start: "0:00", end: "", fade: true, format: "same" },
    fields: [
      { key: "start", label: "Start at", type: "text", placeholder: "0:15" },
      { key: "end", label: "End at (empty: to the end)", type: "text", placeholder: "1:30" },
      { key: "fade", label: "Soft cuts (0.05 s fade)", type: "toggle" },
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    const start = parseTime(o.start) ?? 0;
    const end = parseTime(o.end);
    if (end != null && end <= start) throw new ToolError("The end must come after the start.");
    return done(
      await perFile(input, ctx.signal, (f, p) => {
        const stop = Math.min(end ?? Infinity, seconds(p) || Infinity);
        if (start >= stop) throw new ToolError(`The recording is only ${Math.floor(seconds(p))} s long.`);
        const len = stop - start;
        const fades =
          o.fade && len > 0.2 ? [`afade=t=in:d=0.05`, `afade=t=out:st=${(len - 0.05).toFixed(3)}:d=0.05`] : [];
        return [
          audioJob(f, o.format, "trimmed", fades, [
            "-ss",
            String(start),
            ...(Number.isFinite(stop) ? ["-t", len.toFixed(3)] : []),
          ]),
        ];
      }),
    );
  },
  examples: checked(
    "1:00–1:30 of a song keeps 30 s",
    "no end keeps everything after the start",
    "an end before the start is refused",
  ),
};
export default def;
