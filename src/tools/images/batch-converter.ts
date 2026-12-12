import { imageTool, QUALITY_FIELD } from "../_lib/imagetool";

type Opt = { to: "jpg" | "png" | "webp"; quality: number; side: number };

export default imageTool<Opt>({
  id: "batch-converter",
  name: "Batch Converter",
  keywords: ["batch convert images", "bulk image converter", "convert many photos", "mass convert"],
  about: "Convert a whole folder of pictures to one format at once, optionally shrinking them on the way.",
  suffix: "",
  options: {
    defaults: { to: "jpg", quality: 85, side: 0 },
    fields: [
      {
        key: "to",
        label: "Convert to",
        type: "segmented",
        choices: [
          ["jpg", "JPG"],
          ["png", "PNG"],
          ["webp", "WebP"],
        ],
      },
      { ...QUALITY_FIELD, when: (o) => o.to !== "png" },
      {
        key: "side",
        label: "Longest side",
        type: "chips",
        choices: [
          [0, "Keep"],
          [3840, "3840"],
          [2048, "2048"],
          [1600, "1600"],
          [1080, "1080"],
        ],
      },
    ],
  },
  ops: (o) => (o.side ? [{ op: "resize", width: o.side, height: o.side }] : []),
  encode: (o) => ({ format: o.to, quality: o.quality }),
});
