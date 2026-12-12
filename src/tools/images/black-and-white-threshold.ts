import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { level: number; format: OutFormat };

export default imageTool<Opt>({
  id: "black-and-white-threshold",
  name: "Black & White Threshold",
  keywords: ["threshold", "pure black and white", "bitonal image", "stencil effect"],
  about:
    "Make every pixel pure black or pure white, split at a brightness you choose. Good for stencils and clean scans.",
  suffix: "-bw",
  options: {
    defaults: { level: 128, format: "same" },
    fields: [
      {
        key: "level",
        label: "Split at brightness",
        type: "slider",
        min: 1,
        max: 254,
        ends: ["More black", "More white"],
      },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [{ op: "threshold", level: o.level }],
});
