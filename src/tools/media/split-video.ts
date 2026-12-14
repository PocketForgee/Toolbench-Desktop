import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, fmtTime, parseTime, perFile, seconds, timeOr, videoFiles, type MediaJob } from "../_lib/media";

type Opt = { by: "parts" | "every" | "at"; parts: number; every: string; at: string };

/** Cut points (seconds) for one video. */
export function cuts(o: Opt, len: number): number[] {
  if (o.by === "parts") {
    const n = Math.max(2, Math.min(50, Math.round(+o.parts || 2)));
    return Array.from({ length: n - 1 }, (_, i) => (len * (i + 1)) / n);
  }
  if (o.by === "every") {
    const s = parseTime(o.every);
    if (!s || s < 1) throw new ToolError("Type a length of at least 1 second, like 0:30.");
    if (len / s > 100) throw new ToolError("That makes over 100 parts. Pick a longer length.");
    return Array.from({ length: Math.ceil(len / s) - 1 }, (_, i) => s * (i + 1));
  }
  const at = String(o.at ?? "")
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((t) => parseTime(t)!)
    .filter((t) => t > 0 && t < len)
    .sort((a, b) => a - b);
  if (!at.length) throw new ToolError("Type the times to cut at, like 1:00, 2:30.");
  return at;
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "split-video",
  name: "Split Video",
  category: "Media",
  template: "file",
  keywords: ["split video", "cut into parts", "whatsapp status 30 seconds", "divide video", "chop video"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Cut a long video into parts: a number of equal parts, every 30 seconds (for Status updates), or at the times you mark on the timeline with Split here. Parts are copied without re-encoding, so they're instant; each starts at the nearest keyframe.",
  file: videoFiles(["Splitting", "Split"], true),
  timeline: {
    // The cuts typed or made with "Split here"; only in "At times" mode.
    cuts: (o) =>
      o.by !== "at"
        ? []
        : String(o.at ?? "")
            .split(/[\s,;]+/)
            .map((t) => timeOr(t, null))
            .filter((t): t is number => t != null && t > 0),
    setCuts: (o, cuts) => ({ ...o, by: "at", at: cuts.map(fmtTime).join(", ") }),
  },
  options: {
    defaults: { by: "every", parts: 3, every: "0:30", at: "" },
    fields: [
      {
        key: "by",
        label: "Split",
        type: "segmented",
        choices: [
          ["every", "Every…"],
          ["parts", "Into parts"],
          ["at", "At times"],
        ],
      },
      { key: "every", label: "Every", type: "text", placeholder: "0:30", when: (o) => o.by === "every" },
      { key: "parts", label: "Parts", type: "number", min: 2, max: 50, when: (o) => o.by === "parts" },
      { key: "at", label: "Cut at", type: "text", placeholder: "1:00, 2:30", when: (o) => o.by === "at" },
    ],
  },
  async run(input, o, ctx) {
    return done(
      await perFile(input, ctx.signal, (f, p) => {
        const len = seconds(p);
        const points = [0, ...cuts(o, len), len];
        const ext = f.name.toLowerCase().endsWith(".webm")
          ? "webm"
          : f.name.toLowerCase().endsWith(".mkv")
            ? "mkv"
            : "mp4";
        return points.slice(0, -1).map((s, i): MediaJob => ({
          args: [
            "-ss",
            s.toFixed(3),
            "-t",
            (points[i + 1]! - s).toFixed(3),
            "-i",
            "{in}",
            "-map",
            "0",
            "-c",
            "copy",
            "-avoid_negative_ts",
            "make_zero",
            ...(ext === "mp4" ? ["-movflags", "+faststart"] : []),
            "{out}",
          ],
          out: `{stem}-part${String(i + 1).padStart(2, "0")}.${ext}`,
          duration: points[i + 1]! - s,
        }));
      }),
    );
  },
  examples: checked("a 3 s clip in 3 parts gives three 1 s files", "cut at 0:01 gives 2 parts", "every 0 s is refused"),
};
export default def;
