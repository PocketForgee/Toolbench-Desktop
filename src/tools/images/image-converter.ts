import { imageTool, QUALITY_FIELD } from "../_lib/imagetool";

type Opt = { to: "jpg" | "png" | "webp" | "gif" | "bmp" | "tiff" | "ico"; quality: number };

export default imageTool<Opt>({
  id: "image-converter",
  name: "Image Converter",
  keywords: ["image converter", "convert image format", "change picture format", "photo format converter"],
  about: "Convert pictures between JPG, PNG, WebP, GIF, BMP, TIFF and ICO.",
  suffix: "",
  options: {
    defaults: { to: "jpg", quality: 85 },
    fields: [
      {
        key: "to",
        label: "Convert to",
        type: "select",
        choices: [
          ["jpg", "JPG"],
          ["png", "PNG"],
          ["webp", "WebP"],
          ["gif", "GIF"],
          ["bmp", "BMP"],
          ["tiff", "TIFF"],
          ["ico", "ICO (up to 256 px)"],
        ],
      },
      { ...QUALITY_FIELD, when: (o) => o.to === "jpg" || o.to === "webp" },
    ],
  },
  ops: () => [],
  encode: (o) => ({ format: o.to, quality: o.quality }),
});
