import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, fmtTime, parseTime, perFile, seconds, timeOr, videoFiles } from "../_lib/media";

type Opt = { start: string; length: number; width: number; rate: number };

/** A GIF's rough size: palette GIFs of video run about 0.12 bytes per pixel per frame. */
export function gifEstimate(w: number, h: number, frames: number) {
  return Math.round(w * h * frames * 0.12);
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "video-to-gif",
  name: "Video to GIF",
  category: "Media",
  template: "file",
  keywords: ["video to gif", "make gif", "mp4 to gif", "gif maker", "animated gif from video"],
  io: { in: "video", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Turn a moment of a video into a looping GIF. A palette is built from the clip itself, so colours stay clean. GIFs get big fast: keep them short and small, about 5 s at 480 px wide.",
  file: videoFiles(["Making GIF", "Make GIF"], true),
  timeline: {
    range: (o) => {
      const s = timeOr(o.start, 0) ?? 0;
      return [s, s + (+o.length || 4)];
    },
    // A GIF is at most 15 s; lengths go in half seconds like the slider.
    setRange: (o, start, end) => ({
      ...o,
      start: fmtTime(start),
      length: Math.min(15, Math.max(1, Math.round((end - start) * 2) / 2)),
    }),
    maxLength: 15,
  },
  options: {
    defaults: { start: "0:00", length: 4, width: 480, rate: 12 },
    fields: [
      { key: "start", label: "Start at", type: "text", placeholder: "0:05" },
      { key: "length", label: "Length (seconds)", type: "slider", min: 1, max: 15, step: 0.5 },
      {
        key: "width",
        label: "Width",
        type: "chips",
        choices: [
          [240, "240"],
          [320, "320"],
          [480, "480"],
          [640, "640"],
        ],
      },
      {
        key: "rate",
        label: "Frames per second",
        type: "chips",
        choices: [
          [8, "8"],
          [10, "10"],
          [12, "12"],
          [15, "15"],
          [20, "20"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const start = parseTime(o.start) ?? 0;
    const len = +o.length;
    if (!(len > 0 && len <= 15)) throw new ToolError("Pick a length up to 15 s.");
    const graph = `fps=${+o.rate || 12},scale=${+o.width || 480}:-1:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a`;
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        if (start >= seconds(p)) throw new ToolError(`The video is only ${Math.floor(seconds(p))} s long.`);
        return [
          {
            args: [
              "-ss",
              String(start),
              "-t",
              String(len),
              "-i",
              "{in}",
              "-filter_complex",
              `[0:v:0]${graph}`,
              "-loop",
              "0",
              "{out}",
            ],
            out: "{stem}.gif",
            duration: Math.min(len, seconds(p) - start),
          },
        ];
      }),
    );
  },
  examples: checked(
    "2 s at 10 fps is about 20 frames",
    "a start past the end is refused",
    "lengths over 15 s are refused",
  ),
};
export default def;
