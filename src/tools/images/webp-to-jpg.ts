import { hex6, imageTool, QUALITY_FIELD } from "../_lib/imagetool";

type Opt = { quality: number; bg: string };

export default imageTool<Opt>({
  id: "webp-to-jpg",
  name: "WebP to JPG",
  keywords: ["webp to jpg", "webp to jpeg", "open webp", "convert webp"],
  about: "Turn WebP pictures into JPG, which every app and printer can open.",
  suffix: "",
  file: {
    exts: ["webp"],
    accept: ["image/webp"],
    reject: "Not a WebP.",
    hint: "WebP files. Pick as many as you like.",
  },
  options: {
    defaults: { quality: 85, bg: "#ffffff" },
    fields: [QUALITY_FIELD, { key: "bg", label: "Fill transparent areas with", type: "color" }],
  },
  ops: () => [],
  encode: (o) => ({ format: "jpg", quality: o.quality, bg: hex6(o.bg, "Fill colour") }),
});
