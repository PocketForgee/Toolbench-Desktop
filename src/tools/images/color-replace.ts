import { FORMAT_FIELD, hex6, imageTool, type OutFormat, pct } from "../_lib/imagetool";

type Opt = { from: string; to: string; tolerance: number; format: OutFormat };

export default imageTool<Opt>({
  id: "color-replace",
  name: "Color Replace",
  keywords: ["replace color", "change one colour", "swap colours", "recolor object"],
  about: "Swap one colour in a picture for another, keeping the shading.",
  suffix: "-recolored",
  options: {
    defaults: { from: "#d62828", to: "#1d4ed8", tolerance: 30, format: "same" },
    fields: [
      { key: "from", label: "Replace", type: "color" },
      { key: "to", label: "With", type: "color" },
      { key: "tolerance", label: "How close a match", type: "slider", min: 1, max: 100, ends: ["Exact", "Loose"] },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [
    {
      op: "replace",
      from: hex6(o.from, "Colour to replace"),
      to: hex6(o.to, "New colour"),
      tolerance: pct(o.tolerance),
    },
  ],
});
