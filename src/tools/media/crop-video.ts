import { ToolError, type FileJob, type FileResult, type Rect, type ToolDef } from "../../core/types";
import { fitRatio, ratioRect } from "../../templates/stagebox";
import { checked, done, fps, kbpsFor, perFile, shownSize, videoFiles, videoJob, videoStream } from "../_lib/media";

/** `box`: the crop dragged in the preview window, in fractions of the picture; null keeps the largest centred one. */
type Opt = { ratio: string; place: "center" | "start" | "end"; box?: Rect | null };

const RATIOS: Record<string, number | null> = {
  free: null,
  "1:1": 1,
  "4:5": 4 / 5,
  "9:16": 9 / 16,
  "16:9": 16 / 9,
  "4:3": 4 / 3,
  "21:9": 21 / 9,
};

/** Free shape before any drag: all but a tenth on each side. */
const FREE: Rect = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };

/** A box in fractions as even-sided pixels inside w×h. */
export function pixelBox(w: number, h: number, r: Rect) {
  const x = Math.round(Math.min(Math.max(r.x, 0), 1) * w);
  const y = Math.round(Math.min(Math.max(r.y, 0), 1) * h);
  let cw = Math.min(Math.round(r.w * w), w - x);
  let ch = Math.min(Math.round(r.h * h), h - y);
  cw -= cw % 2;
  ch -= ch % 2;
  return { w: cw, h: ch, x, y };
}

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
    "Crop a video freely or to square, 4:5 for Instagram, 9:16 for Reels and Shorts, 16:9 or 21:9 cinema. Drag the box on the preview to choose what stays.",
  file: videoFiles(["Cropping", "Crop"], true),
  options: {
    defaults: { ratio: "1:1", place: "center", box: null },
    fields: [
      {
        key: "ratio",
        label: "Shape",
        type: "chips",
        choices: Object.keys(RATIOS).map((k) => [k, k === "free" ? "Free" : k]),
      },
    ],
  },
  stage: {
    // A new shape starts again from the largest centred box.
    box: (o, aspect) => {
      const r = RATIOS[o.ratio];
      if (o.box) return r ? fitRatio(o.box, aspect, r) : o.box;
      return r ? ratioRect(aspect, r) : FREE;
    },
    set: (o, box) => ({ ...o, box }),
    ratio: (o) => RATIOS[o.ratio] ?? null,
  },
  async run(input, o, ctx) {
    if (!(o.ratio in RATIOS)) throw new ToolError("Pick a shape.");
    const r = RATIOS[o.ratio] ?? null;
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const [w, h] = shownSize(p);
        if (!w || !h) throw new ToolError("No picture in this file.");
        // The dragged box, held to the shape; else the largest box of the shape, in the middle.
        const rect = o.box ?? (r ? null : FREE);
        const b = rect
          ? pixelBox(w, h, r ? fitRatio(rect, w / h, r) : rect)
          : cropBox(w, h, r ?? 1, o.place ?? "center");
        if (b.w < 16 || b.h < 16) throw new ToolError("The box is too small: make it bigger.");
        return [
          videoJob({
            filters: [`crop=${b.w}:${b.h}:${b.x}:${b.y}`],
            kbps: kbpsFor(b.w, b.h, fps(videoStream(p)?.avg_frame_rate) ?? 30),
            out: `{stem}-${o.ratio === "free" ? "cropped" : o.ratio.replace(":", "x")}.mp4`,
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
