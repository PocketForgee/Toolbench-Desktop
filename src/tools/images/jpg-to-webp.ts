import { imageTool, QUALITY_FIELD } from "../_lib/imagetool";

type Opt = { quality: number };

export default imageTool<Opt>({
  id: "jpg-to-webp",
  name: "JPG to WebP",
  keywords: ["jpg to webp", "jpeg to webp", "webp converter", "smaller images for web"],
  about: "Convert JPG photos to WebP, which is usually a quarter smaller at the same look.",
  suffix: "",
  file: {
    exts: ["jpg", "jpeg"],
    accept: ["image/jpeg"],
    reject: "Not a JPG.",
    hint: "JPG files. Pick as many as you like.",
  },
  options: { defaults: { quality: 85 }, fields: [QUALITY_FIELD] },
  ops: () => [],
  encode: (o) => ({ format: "webp", quality: o.quality }),
});
