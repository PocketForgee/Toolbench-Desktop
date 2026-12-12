import { hex6, imageTool, pct } from "../_lib/imagetool";

type Opt = { color: string; tolerance: number; soft: number; despill: boolean; format: "png" | "webp" };

export default imageTool<Opt>({
  id: "green-screen-remover",
  name: "Green Screen Remover",
  keywords: ["green screen", "chroma key", "remove green background", "blue screen"],
  about: "Remove a green or blue screen behind a subject and clean the green fringe from its edges.",
  suffix: "-keyed",
  options: {
    defaults: { color: "#00b140", tolerance: 30, soft: 12, despill: true, format: "png" },
    fields: [
      { key: "color", label: "Screen colour", type: "color" },
      { key: "tolerance", label: "How close a match", type: "slider", min: 1, max: 80 },
      { key: "soft", label: "Soft edge", type: "slider", min: 0, max: 40 },
      { key: "despill", label: "Remove green fringe", type: "toggle" },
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
    {
      op: "keyOut",
      color: hex6(o.color, "Screen colour"),
      tolerance: pct(o.tolerance),
      soft: pct(o.soft),
      despill: o.despill,
    },
  ],
});
