import { imageTool } from "../_lib/imagetool";

type Opt = Record<string, never>;

export default imageTool<Opt>({
  id: "bmp-to-png",
  name: "BMP to PNG",
  keywords: ["bmp to png", "bitmap to png", "convert bmp", "shrink bmp"],
  about: "Turn old BMP bitmaps into PNG: the same pixels in a far smaller file.",
  suffix: "",
  file: { exts: ["bmp"], accept: ["image/bmp"], reject: "Not a BMP.", hint: "BMP files. Pick as many as you like." },
  ops: () => [],
  encode: () => ({ format: "png" }),
});
