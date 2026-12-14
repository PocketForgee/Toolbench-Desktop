import { ratioRect } from "../../templates/stagebox";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, perFile, shownSize, videoFiles, h264 } from "../_lib/media";

type Opt = { fill: "blur" | "black" | "crop"; size: number };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "video-to-vertical-9-16",
  name: "Video to Vertical 9:16",
  category: "Media",
  template: "file",
  keywords: ["reels", "shorts", "tiktok format", "landscape to portrait", "9:16 video", "vertical video"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Fit a landscape video into a 9:16 frame for Reels, Shorts, TikTok and Status: the whole picture in the middle over a blurred copy of itself, or over black, or cropped to fill the screen.",
  file: videoFiles(["Making vertical", "Make 9:16"], true),
  options: {
    defaults: { fill: "blur", size: 1080 },
    fields: [
      {
        key: "fill",
        label: "Around the video",
        type: "segmented",
        choices: [
          ["blur", "Blurred copy"],
          ["black", "Black"],
          ["crop", "Crop to fill"],
        ],
      },
      {
        key: "size",
        label: "Output",
        type: "segmented",
        choices: [
          [1080, "1080×1920"],
          [720, "720×1280"],
        ],
      },
    ],
  },
  stage: { box: (o, aspect) => (o.fill === "crop" ? ratioRect(aspect, 9 / 16) : null) },
  async run(input, o, ctx) {
    const W = +o.size === 720 ? 720 : 1080;
    const H = (W * 16) / 9;
    const graph =
      o.fill === "crop"
        ? `[0:v:0]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1[v]`
        : o.fill === "black"
          ? `[0:v:0]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1[v]`
          : `[0:v:0]split[a][b];[a]scale=${W / 4}:${H / 4}:force_original_aspect_ratio=increase,crop=${W / 4}:${H / 4},gblur=sigma=8,scale=${W}:${H}[bg];[b]scale=${W}:${H}:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1[v]`;
    if (!["blur", "black", "crop"].includes(o.fill)) throw new ToolError("Pick what goes around the video.");
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        if (!shownSize(p)[0]) throw new ToolError("No picture in this file.");
        return [
          {
            args: [
              "-i",
              "{in}",
              "-filter_complex",
              graph,
              "-map",
              "[v]",
              "-map",
              "0:a:0?",
              "{v}",
              "-c:a",
              "aac",
              "-b:a",
              "128k",
              "-movflags",
              "+faststart",
              "{out}",
            ],
            out: "{stem}-vertical.mp4",
            ...h264(W === 1080 ? 6000 : 3000),
          },
        ];
      }),
    );
  },
  examples: checked(
    "a 640×360 clip becomes 1080×1920 over a blur",
    "crop fills the screen and loses the sides",
    "an unknown fill is refused",
  ),
};
export default def;
