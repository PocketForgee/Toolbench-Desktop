import { FORMAT_FIELD, imageTool, type OutFormat, ratioOp } from "../_lib/imagetool";

type Opt = { deg: number; flip: "none" | "h" | "v"; ratio: string; format: OutFormat };

export default imageTool<Opt>({
  id: "rotate-flip-and-crop-batch",
  name: "Rotate, Flip & Crop (Batch)",
  keywords: ["rotate flip crop", "batch rotate and crop", "fix photo orientation", "crop many photos"],
  about: "Turn, mirror and crop a whole set of photos in one go.",
  suffix: "-edited",
  options: {
    defaults: { deg: 0, flip: "none", ratio: "none", format: "same" },
    fields: [
      {
        key: "deg",
        label: "Turn",
        type: "segmented",
        choices: [
          [0, "None"],
          [90, "90° right"],
          [180, "180°"],
          [270, "90° left"],
        ],
      },
      {
        key: "flip",
        label: "Mirror",
        type: "segmented",
        choices: [
          ["none", "No"],
          ["h", "Left ↔ right"],
          ["v", "Upside down"],
        ],
      },
      {
        key: "ratio",
        label: "Crop to",
        type: "select",
        choices: [
          ["none", "Don't crop"],
          ["1:1", "Square 1:1"],
          ["4:5", "Portrait 4:5"],
          ["3:4", "3:4"],
          ["2:3", "2:3"],
          ["9:16", "Story 9:16"],
          ["3:2", "3:2"],
          ["4:3", "4:3"],
          ["16:9", "Wide 16:9"],
          ["21:9", "21:9"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  stage: { turn: (o) => ({ deg: Number(o.deg), h: o.flip === "h", v: o.flip === "v" }) },
  ops: (o) => [
    { op: "rotate", deg: o.deg },
    ...(o.flip === "none" ? [] : [{ op: "flip", h: o.flip === "h", v: o.flip === "v" }]),
    ...(o.ratio === "none" ? [] : [ratioOp(o.ratio, "center")]),
  ],
});
