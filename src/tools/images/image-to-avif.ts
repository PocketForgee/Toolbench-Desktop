import { imageTool, QUALITY_FIELD } from "../_lib/imagetool";

type Opt = { quality: number };

// Encoded in the engine with ravif (rav1e, speed 7); transparency is kept.
export default imageTool<Opt>({
  id: "image-to-avif",
  name: "Image to AVIF",
  keywords: ["image to avif", "jpg to avif", "png to avif", "avif converter", "smaller than webp"],
  about:
    "Convert JPG, PNG, WebP and other pictures to AVIF, the newest web format: often half the size of JPG at the same look, with transparency kept. Encoding is slower than JPG or WebP, so big batches take a while.",
  suffix: "",
  options: { defaults: { quality: 60 }, fields: [QUALITY_FIELD] },
  ops: () => [],
  encode: (o) => ({ format: "avif", quality: o.quality }),
});
