import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { size: number; format: OutFormat };

export default imageTool<Opt>({
  id: "halftone-generator",
  name: "Halftone Generator",
  keywords: ["halftone", "dot pattern effect", "comic dots", "newspaper print effect"],
  about: "Redraw a photo as black dots on white, bigger where it is darker, like old newspaper print.",
  suffix: "-halftone",
  options: {
    defaults: { size: 2, format: "same" },
    fields: [{ key: "size", label: "Dot size", type: "slider", min: 1, max: 10 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "halftone", size: o.size / 2 }],
});
