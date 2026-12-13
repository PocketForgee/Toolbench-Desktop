import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, fps, kbpsFor, perFile, shownSize, videoFiles, videoJob, videoStream } from "../_lib/media";

type Opt = { level: "light" | "medium" | "strong"; maxSide: number };

const LEVEL = { light: 1, medium: 0.6, strong: 0.35 } as const;

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "compress-video",
  name: "Compress Video",
  category: "Media",
  template: "file",
  keywords: ["compress video", "reduce video size", "smaller mp4", "shrink video for whatsapp", "video compressor"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Make videos smaller to send or store: a lower bitrate and, if you like, a lower resolution. Phone videos often shrink to a quarter with little visible change.",
  file: { ...videoFiles(["Compressing", "Compress"], true), estimate: false },
  options: {
    defaults: { level: "medium", maxSide: 1280 },
    fields: [
      {
        key: "level",
        label: "Compression",
        type: "segmented",
        choices: [
          ["light", "Light"],
          ["medium", "Medium"],
          ["strong", "Strong"],
        ],
      },
      {
        key: "maxSide",
        label: "Largest side",
        type: "chips",
        choices: [
          [0, "Keep"],
          [1920, "1920"],
          [1280, "1280"],
          [854, "854"],
          [640, "640"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const k = LEVEL[o.level];
    if (!k) throw new ToolError("Pick how much to compress.");
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const [w, h] = shownSize(p);
        if (!w || !h) throw new ToolError("No picture in this file.");
        const s = +o.maxSide && Math.max(w, h) > +o.maxSide ? +o.maxSide / Math.max(w, h) : 1;
        const [nw, nh] = [Math.round((w * s) / 2) * 2, Math.round((h * s) / 2) * 2];
        const kbps = kbpsFor(nw, nh, fps(videoStream(p)?.avg_frame_rate) ?? 30) * k;
        return [videoJob({ filters: s < 1 ? [`scale=${nw}:${nh}`] : [], kbps, out: "{stem}-small.mp4" })];
      }),
    );
  },
  examples: checked(
    "a 640×360 clip at 640 max stays 640×360, smaller",
    "a portrait 1080×1920 at 1280 becomes 720×1280",
    "a photo is refused",
  ),
};
export default def;
