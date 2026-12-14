import { FORMAT_FIELD, imageTool, type OutFormat, ratioOp, ratioStage } from "../_lib/imagetool";

type Opt = { ratio: string; focus: string; format: OutFormat };

export default imageTool<Opt>({
  id: "batch-crop-to-ratio",
  name: "Batch Crop to Ratio",
  keywords: ["crop to aspect ratio", "batch crop", "crop square", "crop 16:9"],
  about: "Crop many photos to the same shape (square, 4:5, 16:9 and more), keeping the middle or the side you choose.",
  stage: ratioStage(),
  suffix: "-cropped",
  options: {
    defaults: { ratio: "1:1", focus: "center", format: "same" },
    fields: [
      {
        key: "ratio",
        label: "Shape",
        type: "select",
        choices: [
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
      {
        key: "focus",
        label: "Keep",
        type: "segmented",
        choices: [
          ["center", "Middle"],
          ["top", "Top"],
          ["bottom", "Bottom"],
          ["left", "Left"],
          ["right", "Right"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [ratioOp(o.ratio, o.focus)],
});
