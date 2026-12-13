import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, perFile } from "../_lib/media";

type Opt = { colors: number; scale: number; rate: number };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "gif-compressor",
  name: "GIF Compressor",
  category: "Media",
  template: "file",
  keywords: ["compress gif", "smaller gif", "reduce gif size", "gif optimizer", "gif for discord"],
  io: { in: "image[]", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Make animated GIFs smaller: fewer colours, fewer frames per second and a smaller size. Each halves the file roughly; together they fit chat and forum limits.",
  file: {
    accept: ["image/gif"],
    exts: ["gif"],
    reject: "Not a GIF. Pick an animated .gif.",
    noun: ["GIF", "GIFs"],
    verb: ["Compressing", "Compress"],
    hint: "Animated GIFs.",
    hand: "done on this phone, nothing uploaded",
    many: true,
  },
  options: {
    defaults: { colors: 64, scale: 75, rate: 0 },
    fields: [
      {
        key: "colors",
        label: "Colours",
        type: "chips",
        choices: [
          [256, "256"],
          [128, "128"],
          [64, "64"],
          [32, "32"],
          [16, "16"],
        ],
      },
      {
        key: "scale",
        label: "Size",
        type: "chips",
        choices: [
          [100, "100%"],
          [75, "75%"],
          [50, "50%"],
        ],
      },
      {
        key: "rate",
        label: "Frames per second",
        type: "chips",
        choices: [
          [0, "Keep"],
          [15, "15"],
          [10, "10"],
          [8, "8"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const colors = Math.max(2, Math.min(256, +o.colors || 64));
    const s = +o.scale || 100;
    if (colors === 256 && s === 100 && !+o.rate)
      throw new ToolError("Pick fewer colours, a smaller size or fewer frames.");
    const chain = [
      ...(+o.rate ? [`fps=${+o.rate}`] : []),
      ...(s < 100 ? [`scale=trunc(iw*${s / 100}/2)*2:-1:flags=lanczos`] : []),
    ];
    const graph = `[0:v:0]${chain.length ? chain.join(",") + "," : ""}split[a][b];[a]palettegen=max_colors=${colors}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;
    return done(
      await perFile(input, ctx.signal, () => [
        { args: ["-i", "{in}", "-filter_complex", graph, "-loop", "0", "{out}"], out: "{stem}-small.gif" },
      ]),
    );
  },
  examples: checked("64 colours at 75% makes a smaller GIF", "all settings at full is refused", "a video is refused"),
};
export default def;
