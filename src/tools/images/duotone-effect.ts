import { FORMAT_FIELD, hex6, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { dark: string; light: string; format: OutFormat };

export default imageTool<Opt>({
  id: "duotone-effect",
  name: "Duotone Effect",
  keywords: ["duotone", "two tone image", "two colour effect", "duotone poster"],
  about: "Recolour a photo with two colours, one for the shadows and one for the highlights.",
  suffix: "-duotone",
  options: {
    defaults: { dark: "#1b1f4a", light: "#ffd166", format: "same" },
    fields: [
      { key: "dark", label: "Shadows", type: "color" },
      { key: "light", label: "Highlights", type: "color" },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [{ op: "duotone", dark: hex6(o.dark, "Shadow colour"), light: hex6(o.light, "Highlight colour") }],
});
