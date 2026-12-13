import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, perFile, seconds, videoFiles } from "../_lib/media";

type Opt = { grid: "3x3" | "4x4" | "5x5" | "4x6"; width: number };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "video-thumbnails",
  name: "Video Thumbnails",
  category: "Media",
  template: "file",
  keywords: ["contact sheet", "video preview grid", "thumbnail sheet", "storyboard", "scenes overview"],
  io: { in: "video", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "One picture showing a whole video at a glance: frames from evenly through it, laid out in a grid. Handy to check what's in a long recording before opening it.",
  file: videoFiles(["Making sheet", "Make contact sheet"], true),
  options: {
    defaults: { grid: "4x4", width: 1600 },
    fields: [
      {
        key: "grid",
        label: "Grid",
        type: "segmented",
        choices: [
          ["3x3", "3×3"],
          ["4x4", "4×4"],
          ["5x5", "5×5"],
          ["4x6", "4×6"],
        ],
      },
      {
        key: "width",
        label: "Sheet width",
        type: "chips",
        choices: [
          [1200, "1200"],
          [1600, "1600"],
          [2400, "2400"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const [cols, rows] = String(o.grid).split("x").map(Number) as [number, number];
    if (!cols || !rows) throw new ToolError("Pick a grid.");
    const n = cols * rows;
    const cell = Math.floor((+o.width || 1600) / cols / 2) * 2;
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const len = seconds(p);
        if (!len) throw new ToolError("The video's length is unknown, so frames can't be spread through it.");
        // One frame per slot, from the middle of each slot.
        return [
          {
            args: [
              "-i",
              "{in}",
              "-map",
              "0:v:0",
              "-vf",
              `fps=${n}/${len.toFixed(3)},scale=${cell}:-2,tile=${cols}x${rows}:padding=4:margin=4:color=white`,
              "-frames:v",
              "1",
              "-q:v",
              "3",
              "{out}",
            ],
            out: "{stem}-sheet.jpg",
            duration: len,
          },
        ];
      }),
    );
  },
  examples: checked(
    "a 4×4 sheet holds 16 frames",
    "a 1600 px sheet with 4 columns has 400 px cells",
    "an MP3 is refused",
  ),
};
export default def;
