import { hex6, imageTool, pct } from "../_lib/imagetool";

type Opt = { color: string; tolerance: number; soft: number; format: "png" | "webp" };

export default imageTool<Opt>({
  id: "remove-solid-background",
  name: "Remove Solid Background",
  keywords: ["remove background", "transparent background", "remove backdrop colour", "cut out product"],
  about: "Make a plain-coloured background transparent: product shots on a sweep, logos on a colour, clip art.",
  suffix: "-cutout",
  options: {
    defaults: { color: "#ffffff", tolerance: 15, soft: 10, format: "png" },
    fields: [
      { key: "color", label: "Background colour", type: "color" },
      { key: "tolerance", label: "How close a match", type: "slider", min: 1, max: 80 },
      { key: "soft", label: "Soft edge", type: "slider", min: 0, max: 40 },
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
  ops: (o) => [
    { op: "keyOut", color: hex6(o.color, "Background colour"), tolerance: pct(o.tolerance), soft: pct(o.soft) },
  ],
});
