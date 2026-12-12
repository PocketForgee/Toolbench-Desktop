import { FORMAT_FIELD, hex6, imageTool, type OutFormat, pct } from "../_lib/imagetool";

type Opt = { color: string; amount: number; format: OutFormat };

export default imageTool<Opt>({
  id: "colorize-image",
  name: "Colorize Image",
  keywords: ["colorize", "tint photo", "colour overlay", "monochrome tint"],
  about: "Wash a photo in one colour, keeping its light and shade.",
  suffix: "-tinted",
  options: {
    defaults: { color: "#3a86ff", amount: 80, format: "same" },
    fields: [
      { key: "color", label: "Colour", type: "color" },
      { key: "amount", label: "Strength", type: "slider", min: 0, max: 100 },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [{ op: "colorize", color: hex6(o.color), amount: pct(o.amount) }],
});
