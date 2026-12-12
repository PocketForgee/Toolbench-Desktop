import { imageTool } from "../_lib/imagetool";

type Opt = { quality: number; side: number };

export default imageTool<Opt>({
  id: "image-optimizer",
  name: "Image Optimizer",
  keywords: ["optimize images for web", "smaller image same format", "web image optimizer", "speed up website images"],
  about:
    "Make pictures lighter for a website or email while keeping their format: JPG and WebP are re-encoded at a web-ready quality, PNG is squeezed losslessly, and camera details are dropped.",
  suffix: "-opt",
  file: {
    exts: ["jpg", "jpeg", "png", "webp"],
    accept: ["image/jpeg", "image/png", "image/webp"],
    reject: "Not a web picture. Pick JPG, PNG or WebP.",
    hint: "JPG, PNG or WebP. Pick as many as you like.",
    estimate: false,
  },
  options: {
    defaults: { quality: 82, side: 2048 },
    fields: [
      {
        key: "quality",
        label: "Quality (JPG, WebP)",
        type: "slider",
        min: 40,
        max: 95,
        ends: ["Smaller file", "Sharper photo"],
      },
      {
        key: "side",
        label: "Longest side at most",
        type: "chips",
        choices: [
          [0, "Keep"],
          [3840, "3840"],
          [2560, "2560"],
          [2048, "2048"],
          [1600, "1600"],
          [1200, "1200"],
        ],
      },
    ],
  },
  ops: (o) => (o.side ? [{ op: "resize", width: o.side, height: o.side }] : []),
  encode: (o) => ({ format: "same", quality: o.quality }),
});
