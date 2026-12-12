import { imageTool } from "../_lib/imagetool";

type Opt = Record<string, never>;

export default imageTool<Opt>({
  id: "gif-to-png",
  name: "GIF to PNG",
  keywords: ["gif to png", "convert gif", "gif still", "first frame of gif"],
  about: "Turn a GIF into a PNG. For an animated GIF you get its first frame; use GIF Frame Extractor for all of them.",
  suffix: "",
  file: { exts: ["gif"], accept: ["image/gif"], reject: "Not a GIF.", hint: "GIF files. Pick as many as you like." },
  ops: () => [],
  encode: () => ({ format: "png" }),
});
