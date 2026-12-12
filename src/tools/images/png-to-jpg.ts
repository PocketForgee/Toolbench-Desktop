import { hex6, imageTool, QUALITY_FIELD } from "../_lib/imagetool";

type Opt = { quality: number; bg: string };

export default imageTool<Opt>({
  id: "png-to-jpg",
  name: "PNG to JPG",
  keywords: ["png to jpg", "png to jpeg", "convert png", "smaller than png"],
  about: "Turn PNG pictures into much smaller JPG files. Transparent areas are filled with a colour you choose.",
  suffix: "",
  file: { exts: ["png"], accept: ["image/png"], reject: "Not a PNG.", hint: "PNG files. Pick as many as you like." },
  options: {
    defaults: { quality: 85, bg: "#ffffff" },
    fields: [QUALITY_FIELD, { key: "bg", label: "Fill transparent areas with", type: "color" }],
  },
  ops: () => [],
  encode: (o) => ({ format: "jpg", quality: o.quality, bg: hex6(o.bg, "Fill colour") }),
});
