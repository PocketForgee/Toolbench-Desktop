import { imageTool, QUALITY_FIELD } from "../_lib/imagetool";

type Opt = { quality: number };

export default imageTool<Opt>({
  id: "png-to-webp",
  name: "PNG to WebP",
  keywords: ["png to webp", "transparent webp", "webp converter", "compress png"],
  about: "Convert PNG pictures to WebP, keeping transparency, usually far smaller.",
  suffix: "",
  file: { exts: ["png"], accept: ["image/png"], reject: "Not a PNG.", hint: "PNG files. Pick as many as you like." },
  options: { defaults: { quality: 85 }, fields: [QUALITY_FIELD] },
  ops: () => [],
  encode: (o) => ({ format: "webp", quality: o.quality }),
});
