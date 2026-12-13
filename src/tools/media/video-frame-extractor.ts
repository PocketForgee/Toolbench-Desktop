import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, perFile, seconds, videoFiles } from "../_lib/media";

type Opt = { every: number; format: "jpg" | "png"; max: number };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "video-frame-extractor",
  name: "Video Frame Extractor",
  category: "Media",
  template: "file",
  keywords: ["extract frames", "video to images", "save frame", "frames to jpg", "screenshot video"],
  io: { in: "video", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Save frames of a video as pictures: one every second, every few seconds, or every frame of a short clip. Full resolution, as JPG or lossless PNG.",
  file: videoFiles(["Extracting", "Extract frames"], true),
  options: {
    defaults: { every: 1, format: "jpg", max: 300 },
    fields: [
      {
        key: "every",
        label: "One picture every",
        type: "chips",
        choices: [
          [0, "Frame"],
          [0.5, "0.5 s"],
          [1, "1 s"],
          [2, "2 s"],
          [5, "5 s"],
          [10, "10 s"],
          [30, "30 s"],
        ],
      },
      {
        key: "format",
        label: "Save as",
        type: "segmented",
        choices: [
          ["jpg", "JPG"],
          ["png", "PNG"],
        ],
      },
      {
        key: "max",
        label: "At most",
        type: "chips",
        choices: [
          [50, "50"],
          [100, "100"],
          [300, "300"],
          [1000, "1000"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const every = +o.every;
    if (!(every >= 0)) throw new ToolError("Pick how often to save a picture.");
    const ext = o.format === "png" ? "png" : "jpg";
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const filter = every ? [`fps=1/${every}`] : [];
        const max = Math.max(1, +o.max || 300);
        return [
          {
            args: [
              "-i",
              "{in}",
              "-map",
              "0:v:0",
              ...(filter.length ? ["-vf", filter.join(",")] : []),
              "-frames:v",
              String(max),
              ...(ext === "jpg" ? ["-q:v", "2"] : []),
              "-fps_mode",
              "passthrough",
              "{out}",
            ],
            out: `{stem}-%04d.${ext}`,
            duration: seconds(p),
          },
        ];
      }),
    );
  },
  examples: checked(
    "one a second from a 3 s clip gives 3 pictures",
    "every frame of a 1 s 25 fps clip gives 25",
    "a song is refused",
  ),
};
export default def;
