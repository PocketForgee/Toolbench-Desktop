import { imageTool } from "../_lib/imagetool";

type Opt = Record<string, never>;

export default imageTool<Opt>({
  id: "ico-to-png",
  name: "ICO to PNG",
  keywords: ["ico to png", "icon to png", "favicon to png", "convert ico"],
  about: "Turn a Windows icon or favicon (.ico) into a PNG, at the largest size inside it.",
  suffix: "",
  file: {
    exts: ["ico"],
    accept: ["image/x-icon", "image/vnd.microsoft.icon"],
    reject: "Not an ICO.",
    hint: "ICO files. Pick as many as you like.",
  },
  ops: () => [],
  encode: () => ({ format: "png" }),
});
