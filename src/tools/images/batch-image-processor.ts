import { FORMAT_FIELD, imageTool, QUALITY_FIELD, ratioOp, type Op, type OutFormat } from "../_lib/imagetool";
import { WATERMARK_DEFAULTS, watermarkOps } from "./image-watermark";

type Opt = {
  maxSide: number;
  shape: string;
  rotate: number;
  look: "same" | "auto" | "gray" | "sharp";
  mark: string;
  format: OutFormat;
  quality: number;
};

export default imageTool<Opt>({
  id: "batch-image-processor",
  name: "Batch Image Processor",
  keywords: [
    "batch image processor",
    "bulk edit photos",
    "resize crop convert many images",
    "process photos in one go",
  ],
  about:
    "Run several steps on a whole batch of photos at once, in this order: crop to a shape, turn, shrink to a size, fix the look, add a © line, then save as the format you pick. Leave a step on its first choice to skip it.",
  suffix: "-done",
  file: { hint: "Pick as many photos as you like." },
  options: {
    defaults: { maxSide: 2048, shape: "", rotate: 0, look: "same", mark: "", format: "jpg", quality: 82 },
    fields: [
      {
        key: "shape",
        label: "Crop to",
        type: "chips",
        choices: [
          ["", "Keep"],
          ["1:1", "1:1"],
          ["4:5", "4:5"],
          ["3:2", "3:2"],
          ["16:9", "16:9"],
        ],
      },
      {
        key: "rotate",
        label: "Turn",
        type: "chips",
        choices: [
          [0, "No"],
          [90, "90° right"],
          [180, "180°"],
          [270, "90° left"],
        ],
      },
      {
        key: "maxSide",
        label: "Longest side at most",
        type: "chips",
        choices: [
          [0, "Keep"],
          [1080, "1080"],
          [1600, "1600"],
          [2048, "2048"],
          [3000, "3000"],
        ],
      },
      {
        key: "look",
        label: "Look",
        type: "segmented",
        choices: [
          ["same", "As is"],
          ["auto", "Auto fix"],
          ["gray", "Black & white"],
          ["sharp", "Sharper"],
        ],
      },
      { key: "mark", label: "© line (optional)", type: "text", placeholder: "© Asha Verma 2026" },
      FORMAT_FIELD,
      QUALITY_FIELD,
    ],
  },
  async ops(o) {
    const out: Op[] = [];
    if (o.shape) out.push(ratioOp(o.shape));
    if (o.rotate) out.push({ op: "rotate", deg: Number(o.rotate) });
    if (o.maxSide > 0) out.push({ op: "resize", width: o.maxSide, height: o.maxSide, fit: "fit" });
    if (o.look === "auto") out.push({ op: "autoLevels" });
    if (o.look === "gray") out.push({ op: "gray" });
    if (o.look === "sharp") out.push({ op: "sharpen", amount: 0.6 });
    if (String(o.mark ?? "").trim())
      out.push(...(await watermarkOps({ ...WATERMARK_DEFAULTS, text: o.mark, opacity: 70 })));
    return out;
  },
  encode: (o) => ({ format: o.format, quality: o.quality }),
});
