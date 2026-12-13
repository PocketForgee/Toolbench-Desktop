import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { FORMAT_FIELD, audioFiles, audioJob, checked, done, perFile, seconds, type MediaJob } from "../_lib/media";
import { cuts } from "./split-video";

type Opt = { by: "parts" | "every" | "at"; parts: number; every: string; at: string; format: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "audio-splitter",
  name: "Audio Splitter",
  category: "Media",
  template: "file",
  keywords: ["split audio", "cut mp3 into parts", "divide recording", "split audiobook", "chop audio"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Cut a long recording into parts: equal parts, a part every 10 minutes, or at the times you type, like the start of each song in a full album.",
  file: audioFiles(["Splitting", "Split"], true),
  options: {
    defaults: { by: "every", parts: 3, every: "10:00", at: "", format: "same" },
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
      { key: "every", label: "Every", type: "text", placeholder: "10:00", when: (o) => o.by === "every" },
      { key: "parts", label: "Parts", type: "number", min: 2, max: 50, when: (o) => o.by === "parts" },
      { key: "at", label: "Cut at", type: "text", placeholder: "3:41, 7:02, 10:30", when: (o) => o.by === "at" },
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    return done(
      await perFile(input, ctx.signal, (f, p) => {
        const len = seconds(p);
        const pts = [0, ...cuts(o, len), len];
        return pts.slice(0, -1).map((s, i): MediaJob => {
          const d = pts[i + 1]! - s;
          return {
            ...audioJob(
              f,
              o.format,
              `part${String(i + 1).padStart(2, "0")}`,
              [],
              ["-ss", s.toFixed(3), "-t", d.toFixed(3)],
            ),
            duration: d,
          };
        });
      }),
    );
  },
  examples: checked(
    "a 12 s file in 3 parts gives three 4 s files",
    "cut at 0:05 gives 2 parts",
    "cut times past the end are ignored",
  ),
};
export default def;
