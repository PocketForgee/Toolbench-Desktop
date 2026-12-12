import { imageTool, QUALITY_FIELD } from "../_lib/imagetool";

type Opt = { to: "tiff" | "jpg" | "png" | "webp"; quality: number };

export default imageTool<Opt>({
  id: "tiff-converter",
  name: "TIFF Converter",
  keywords: ["tiff converter", "tif to jpg", "convert to tiff", "tiff to png"],
  about: "Convert TIFF scans to JPG, PNG or WebP, or save any picture as a TIFF for print.",
  suffix: "",
  options: {
    defaults: { to: "jpg", quality: 90 },
    fields: [
      {
        key: "to",
        label: "Convert to",
        type: "segmented",
        choices: [
          ["jpg", "JPG"],
          ["png", "PNG"],
          ["webp", "WebP"],
          ["tiff", "TIFF"],
        ],
      },
      { ...QUALITY_FIELD, when: (o) => o.to === "jpg" || o.to === "webp" },
    ],
  },
  ops: () => [],
  encode: (o) => ({ format: o.to, quality: o.quality }),
});
