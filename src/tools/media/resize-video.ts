import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, fps, kbpsFor, perFile, shownSize, videoFiles, videoJob, videoStream } from "../_lib/media";

type Opt = { height: number };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "resize-video",
  name: "Resize Video",
  category: "Media",
  template: "file",
  keywords: ["resize video", "change resolution", "1080p to 720p", "smaller video", "downscale video"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Change a video's resolution, like 4K or 1080p down to 720p or 480p, keeping its shape. Smaller resolutions make much smaller files that still look fine on phones.",
  file: videoFiles(["Resizing", "Resize"], true),
  options: {
    defaults: { height: 720 },
    fields: [
      {
        key: "height",
        label: "Resolution (the short side)",
        type: "chips",
        choices: [
          [2160, "4K"],
          [1440, "1440p"],
          [1080, "1080p"],
          [720, "720p"],
          [480, "480p"],
          [360, "360p"],
          [240, "240p"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const H = +o.height;
    if (!(H >= 120 && H <= 4320)) throw new ToolError("Pick a resolution.");
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const [w, h] = shownSize(p);
        if (!w || !h) throw new ToolError("No picture in this file.");
        // The short side becomes H, so portrait and landscape both work.
        const k = H / Math.min(w, h);
        const [nw, nh] = [Math.round((w * k) / 2) * 2, Math.round((h * k) / 2) * 2];
        return [
          videoJob({
            filters: [`scale=${nw}:${nh}:flags=lanczos`],
            kbps: kbpsFor(nw, nh, fps(videoStream(p)?.avg_frame_rate) ?? 30),
            out: `{stem}-${H}p.mp4`,
          }),
        ];
      }),
    );
  },
  examples: checked(
    "a 640×360 video at 240p is 426×240",
    "a portrait video keeps its shape",
    "no resolution is refused",
  ),
};
export default def;
