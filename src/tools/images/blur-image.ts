import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { radius: number; format: OutFormat };

export default imageTool<Opt>({
  id: "blur-image",
  name: "Blur Image",
  keywords: ["blur image", "gaussian blur", "soften photo", "blurry background"],
  about: "Blur whole pictures, from a soft touch to unrecognisable.",
  suffix: "-blur",
  options: {
    defaults: { radius: 10, format: "same" },
    fields: [{ key: "radius", label: "Blur", type: "slider", min: 1, max: 100 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "blur", radius: o.radius / 10 }],
});
