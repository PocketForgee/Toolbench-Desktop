import { imageTool } from "../_lib/imagetool";

type Opt = Record<string, never>;

export default imageTool<Opt>({
  id: "jpg-to-png",
  name: "JPG to PNG",
  keywords: ["jpg to png", "jpeg to png", "convert jpg", "lossless png"],
  about: "Turn JPG photos into PNG files, pixel for pixel. Handy when a site or app wants PNG.",
  suffix: "",
  file: {
    exts: ["jpg", "jpeg"],
    accept: ["image/jpeg"],
    reject: "Not a JPG.",
    hint: "JPG files. Pick as many as you like.",
  },
  ops: () => [],
  encode: () => ({ format: "png" }),
});
