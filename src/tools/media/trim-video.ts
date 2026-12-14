import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import {
  checked,
  done,
  kbpsFor,
  parseTime,
  perFile,
  seconds,
  shownSize,
  videoFiles,
  videoJob,
  videoStream,
  fps,
  fmtTime,
  timeOr,
} from "../_lib/media";

type Opt = { start: string; end: string; exact: boolean };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "trim-video",
  name: "Trim Video",
  category: "Media",
  template: "file",
  keywords: ["cut video", "trim mp4", "shorten video", "clip video", "video cutter"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Keep only part of a video: drag the handles on the timeline, or type where it starts and ends. Fast mode copies without re-encoding, so it's instant with no quality loss, but starts at the nearest keyframe (up to a few seconds early). Exact mode re-encodes to cut on the frame.",
  file: videoFiles(["Cutting", "Trim"], true),
  timeline: {
    range: (o) => [timeOr(o.start, 0) ?? 0, timeOr(o.end, null)],
    setRange: (o, start, end, dur) => ({ ...o, start: fmtTime(start), end: end >= dur - 0.05 ? "" : fmtTime(end) }),
  },
  options: {
    defaults: { start: "0:00", end: "", exact: false },
    fields: [
      { key: "start", label: "Start at", type: "text", placeholder: "0:15" },
      { key: "end", label: "End at (empty: to the end)", type: "text", placeholder: "1:30" },
      { key: "exact", label: "Exact cut (re-encode, slower)", type: "toggle" },
    ],
  },
  async run(input, o, ctx) {
    const start = parseTime(o.start) ?? 0;
    const end = parseTime(o.end);
    if (end != null && end <= start) throw new ToolError("The end must come after the start.");
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const len = Math.min(end ?? Infinity, seconds(p)) - start;
        if (len <= 0) throw new ToolError(`The video is only ${Math.floor(seconds(p))} s long.`);
        const cut = ["-ss", String(start), "-t", len.toFixed(3)];
        if (!o.exact)
          return [
            {
              args: [
                ...cut,
                "-i",
                "{in}",
                "-map",
                "0",
                "-c",
                "copy",
                "-avoid_negative_ts",
                "make_zero",
                "-movflags",
                "+faststart",
                "{out}",
              ],
              out: "{stem}-trimmed.mp4",
              duration: len,
            },
          ];
        const [w, h] = shownSize(p);
        return [
          {
            ...videoJob({
              pre: cut,
              kbps: kbpsFor(w, h, fps(videoStream(p)?.avg_frame_rate) ?? 30),
              out: "{stem}-trimmed.mp4",
            }),
            duration: len,
          },
        ];
      }),
    );
  },
  examples: checked("0:01–0:02 keeps one second", "exact mode cuts on the frame", "an end before the start is refused"),
};
export default def;
