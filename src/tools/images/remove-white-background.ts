import { imageTool, pct } from "../_lib/imagetool";

type Opt = { tolerance: number; format: "png" | "webp" };

export default imageTool<Opt>({
  id: "remove-white-background",
  name: "Remove White Background",
  keywords: ["remove white background", "white to transparent", "transparent logo", "delete white"],
  about: "Turn the white background of logos, drawings and scans transparent.",
  suffix: "-transparent",
  options: {
    defaults: { tolerance: 10, format: "png" },
    fields: [
      { key: "tolerance", label: "Also remove near-white", type: "slider", min: 1, max: 60 },
      {
        key: "format",
        label: "Save as",
        type: "segmented",
        choices: [
          ["png", "PNG"],
          ["webp", "WebP"],
        ],
      },
    ],
  },
  ops: (o) => [{ op: "keyOut", color: "#ffffff", tolerance: pct(o.tolerance), soft: pct(o.tolerance) / 2 }],
});
