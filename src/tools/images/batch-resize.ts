import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { side: number; format: OutFormat };

export default imageTool<Opt>({
  id: "batch-resize",
  name: "Batch Resize",
  keywords: ["batch resize", "resize many photos", "bulk resize images", "shrink photos"],
  about: "Shrink many photos at once so their longest side fits a size. Smaller photos are left as they are.",
  suffix: "-small",
  options: {
    defaults: { side: 1920, format: "same" },
    fields: [
      {
        key: "side",
        label: "Longest side",
        type: "chips",
        choices: [
          [3840, "3840"],
          [2560, "2560"],
          [1920, "1920"],
          [1280, "1280"],
          [1080, "1080"],
          [800, "800"],
          [640, "640"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [{ op: "resize", width: o.side, height: o.side }],
});
