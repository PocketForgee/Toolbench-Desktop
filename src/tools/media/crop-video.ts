import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, fps, kbpsFor, perFile, shownSize, videoFiles, videoJob, videoStream } from "../_lib/media";

type Opt = { ratio: string; place: "center" | "start" | "end" };

const RATIOS: Record<string, number> = {
  "1:1": 1,
  "4:5": 4 / 5,
  "9:16": 9 / 16,
  "16:9": 16 / 9,
  "4:3": 4 / 3,
  "21:9": 21 / 9,
};

/** The largest crop of `ratio` that fits w×h, even-sided, placed at the start, centre or end. */
export function cropBox(w: number, h: number, ratio: number, place: Opt["place"]) {
  let cw = w;
  let ch = Math.round(w / ratio);
  if (ch > h) {
    ch = h;
    cw = Math.round(h * ratio);
  }
  cw -= cw % 2;
  ch -= ch % 2;
  const k = place === "start" ? 0 : place === "end" ? 1 : 0.5;
  return { w: cw, h: ch, x: Math.round((w - cw) * k), y: Math.round((h - ch) * k) };
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "crop-video",
  name: "Crop Video",
  category: "Media",
  template: "file",
  keywords: ["crop video", "square video", "instagram 4:5", "remove black bars", "cut edges video"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Crop a video to square, 4:5 for Instagram, 9:16 for Reels and Shorts, 16:9 or 21:9 cinema. Keep the middle, or the top or left, or the bottom or right.",
  file: videoFiles(["Cropping", "Crop"], true),
  options: {
    defaults: { ratio: "1:1", place: "center" },
    fields: [
      { key: "ratio", label: "Shape", type: "chips", choices: Object.keys(RATIOS).map((k) => [k, k]) },
      {
        key: "place",
        label: "Keep",
        type: "segmented",
        choices: [
          ["start", "Top / left"],
          ["center", "Middle"],
          ["end", "Bottom / right"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const r = RATIOS[o.ratio];
    if (!r) throw new ToolError("Pick a shape.");
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const [w, h] = shownSize(p);
        if (!w || !h) throw new ToolError("No picture in this file.");
        const b = cropBox(w, h, r, o.place);
        return [
          videoJob({
            filters: [`crop=${b.w}:${b.h}:${b.x}:${b.y}`],
            kbps: kbpsFor(b.w, b.h, fps(videoStream(p)?.avg_frame_rate) ?? 30),
            out: `{stem}-${o.ratio.replace(":", "x")}.mp4`,
          }),
        ];
      }),
    );
  },
  examples: checked(
    "a 320×240 video cropped square is 240×240",
    "9:16 from landscape keeps the middle strip",
    "no shape picked is refused",
  ),
};
export default def;
