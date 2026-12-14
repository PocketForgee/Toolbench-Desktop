import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { deg: number; format: OutFormat };

export default imageTool<Opt>({
  id: "batch-rotate",
  name: "Batch Rotate",
  keywords: ["batch rotate", "rotate many photos", "turn photos sideways", "fix sideways photos"],
  about: "Turn a whole set of photos a quarter or half turn at once, without losing quality.",
  suffix: "-rotated",
  options: {
    defaults: { deg: 90, format: "same" },
    fields: [
      {
        key: "deg",
        label: "Turn",
        type: "segmented",
        choices: [
          [90, "90° right"],
          [180, "180°"],
          [270, "90° left"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  stage: { turn: (o) => ({ deg: Number(o.deg) }) },
  ops: (o) => [{ op: "rotate", deg: o.deg }],
});
