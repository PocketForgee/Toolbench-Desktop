import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { dir: "h" | "v" | "both"; format: OutFormat };

export default imageTool<Opt>({
  id: "image-flipper",
  name: "Image Flipper",
  keywords: ["flip image", "mirror photo", "flip horizontally", "mirror selfie"],
  about: "Mirror pictures left to right (like fixing a selfie) or upside down.",
  suffix: "-flipped",
  options: {
    defaults: { dir: "h", format: "same" },
    fields: [
      {
        key: "dir",
        label: "Flip",
        type: "segmented",
        choices: [
          ["h", "Left ↔ right"],
          ["v", "Upside down"],
          ["both", "Both"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  stage: { turn: (o) => ({ deg: 0, h: o.dir !== "v", v: o.dir !== "h" }) },
  ops: (o) => [{ op: "flip", h: o.dir !== "v", v: o.dir !== "h" }],
});
