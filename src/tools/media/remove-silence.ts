import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { FORMAT_FIELD, audioFiles, audioJob, checked, done, perFile } from "../_lib/media";

type Opt = { level: number; pause: number; edges: boolean; format: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "remove-silence",
  name: "Remove Silence",
  category: "Media",
  template: "file",
  keywords: ["remove silence", "cut pauses", "trim dead air", "tighten podcast", "skip silence"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Shorten the silent stretches in a recording: dead air in a lecture, long pauses in a voice note. Every pause longer than the length you pick is cut down to it, so speech still sounds natural.",
  file: audioFiles(["Removing silence", "Remove silence"], true),
  options: {
    defaults: { level: -45, pause: 0.5, edges: true, format: "same" },
    fields: [
      {
        key: "level",
        label: "Counts as silence below",
        type: "segmented",
        choices: [
          [-55, "Very quiet (−55 dB)"],
          [-45, "Quiet (−45 dB)"],
          [-35, "Noisy room (−35 dB)"],
        ],
      },
      { key: "pause", label: "Shorten pauses to (s)", type: "slider", min: 0.1, max: 2, step: 0.1 },
      { key: "edges", label: "Also trim the start and end", type: "toggle" },
      FORMAT_FIELD,
    ],
  },
  async run(input, o, ctx) {
    const db = [-55, -45, -35].includes(+o.level) ? +o.level : -45;
    const pause = Math.max(0.1, Math.min(2, +o.pause || 0.5));
    // FFmpeg 7's silenceremove keeps stop_duration of every longer gap: exactly "shorten pauses to".
    const fx = [
      `silenceremove=${o.edges ? `start_periods=1:start_threshold=${db}dB:` : ""}stop_periods=-1:stop_duration=${pause}:stop_threshold=${db}dB:detection=peak`,
    ];
    return done(await perFile(input, ctx.signal, (f) => [audioJob(f, o.format, "tight", fx)]));
  },
  examples: checked(
    "three 1 s pauses at 0.3 s turn 6 s into 3.9 s",
    "the start and end can be left alone",
    "an image is refused",
  ),
};
export default def;
