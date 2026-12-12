import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = {
  tlx: number;
  tly: number;
  trx: number;
  try: number;
  brx: number;
  bry: number;
  blx: number;
  bly: number;
  format: OutFormat;
};

const corner = (k: string, label: string) => ({ key: k, label, type: "slider" as const, min: 0, max: 100 });

export default imageTool<Opt>({
  id: "image-perspective-fix",
  name: "Image Perspective Fix",
  keywords: ["perspective correction", "straighten document photo", "keystone fix", "flatten tilted picture"],
  about:
    "Flatten a page, whiteboard, sign or screen shot at an angle: set where its four corners are (percent across and down the photo) and it is pulled out into a straight rectangle.",
  suffix: "-flat",
  options: {
    defaults: { tlx: 10, tly: 10, trx: 90, try: 10, brx: 90, bry: 90, blx: 10, bly: 90, format: "same" },
    fields: [
      corner("tlx", "Top-left corner, across"),
      corner("tly", "Top-left corner, down"),
      corner("trx", "Top-right corner, across"),
      corner("try", "Top-right corner, down"),
      corner("brx", "Bottom-right corner, across"),
      corner("bry", "Bottom-right corner, down"),
      corner("blx", "Bottom-left corner, across"),
      corner("bly", "Bottom-left corner, down"),
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [
    {
      op: "perspective",
      corners: [
        [o.tlx / 100, o.tly / 100],
        [o.trx / 100, o.try / 100],
        [o.brx / 100, o.bry / 100],
        [o.blx / 100, o.bly / 100],
      ],
    },
  ],
});
