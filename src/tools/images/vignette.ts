import { FORMAT_FIELD, imageTool, type OutFormat, pct } from "../_lib/imagetool";

type Opt = { amount: number; format: OutFormat };

export default imageTool<Opt>({
  id: "vignette",
  name: "Vignette",
  keywords: ["vignette", "dark corners", "fade edges", "photo vignette"],
  about: "Darken the edges and corners of photos to draw the eye to the middle.",
  suffix: "-vignette",
  options: {
    defaults: { amount: 60, format: "same" },
    fields: [{ key: "amount", label: "Strength", type: "slider", min: 0, max: 100 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "vignette", amount: pct(o.amount) }],
});
