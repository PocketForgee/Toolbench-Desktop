import { imageTool } from "../_lib/imagetool";

type Opt = Record<string, never>;

export default imageTool<Opt>({
  id: "webp-to-png",
  name: "WebP to PNG",
  keywords: ["webp to png", "convert webp", "webp transparent png", "open webp"],
  about: "Turn WebP pictures into PNG, keeping transparency and every pixel.",
  suffix: "",
  file: {
    exts: ["webp"],
    accept: ["image/webp"],
    reject: "Not a WebP.",
    hint: "WebP files. Pick as many as you like.",
  },
  ops: () => [],
  encode: () => ({ format: "png" }),
});
