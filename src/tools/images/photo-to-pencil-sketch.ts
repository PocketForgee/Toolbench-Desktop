import { FORMAT_FIELD, imageTool, type OutFormat, pct } from "../_lib/imagetool";

type Opt = { dark: number; format: OutFormat };

export default imageTool<Opt>({
  id: "photo-to-pencil-sketch",
  name: "Photo to Pencil Sketch",
  keywords: ["pencil sketch", "photo to drawing", "sketch effect", "line drawing from photo"],
  about: "Turn a photo into a pencil sketch.",
  suffix: "-sketch",
  options: {
    defaults: { dark: 0, format: "same" },
    fields: [{ key: "dark", label: "Darker lines", type: "slider", min: 0, max: 100 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "sketch" }, ...(o.dark ? [{ op: "gamma", gamma: 1 - pct(o.dark, 0) * 0.7 }] : [])],
});
