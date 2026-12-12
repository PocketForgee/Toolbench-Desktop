import { FORMAT_FIELD, imageTool, QUALITY_FIELD, type OutFormat } from "../_lib/imagetool";
import { WATERMARK_DEFAULTS, WATERMARK_FIELDS, watermarkOps, type WatermarkOpt } from "./image-watermark";

type Opt = WatermarkOpt & { maxSide: number; format: OutFormat; quality: number };

export default imageTool<Opt>({
  id: "batch-watermark",
  name: "Batch Watermark",
  keywords: ["batch watermark", "watermark many photos", "bulk watermark images", "watermark and resize"],
  about:
    "Watermark a whole folder of photos in one go and make them ready to post: the same mark on every photo, sized to each, then shrunk to a web size and saved as JPG or WebP. Pick hundreds at once; nothing is uploaded.",
  suffix: "-wm",
  file: { hint: "Pick as many photos as you like." },
  options: {
    defaults: { ...WATERMARK_DEFAULTS, tile: true, maxSide: 2048, format: "jpg", quality: 82 },
    fields: [
      ...WATERMARK_FIELDS,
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
      FORMAT_FIELD,
      QUALITY_FIELD,
    ],
  },
  async ops(o) {
    const shrink = o.maxSide > 0 ? [{ op: "resize", width: o.maxSide, height: o.maxSide, fit: "inside" }] : [];
    return [...shrink, ...(await watermarkOps(o))];
  },
  encode: (o) => ({ format: o.format, quality: o.quality }),
});
