import { imageTool } from "../_lib/imagetool";

type Opt = { format: "png" | "jpg" | "webp" };

export default imageTool<Opt>({
  id: "gif-frame-extractor",
  name: "GIF Frame Extractor",
  keywords: ["extract gif frames", "gif to images", "split gif into frames", "gif to png sequence"],
  about:
    "Save every frame of an animated GIF as its own picture (up to 500), each whole as it appears on screen. Names carry the frame number and how long it shows.",
  suffix: "",
  file: { exts: ["gif"], accept: ["image/gif"], reject: "Not a GIF.", hint: "An animated GIF." },
  options: {
    defaults: { format: "png" },
    fields: [
      {
        key: "format",
        label: "Save frames as",
        type: "segmented",
        choices: [
          ["png", "PNG"],
          ["jpg", "JPG"],
          ["webp", "WebP"],
        ],
      },
    ],
  },
  job: { tool: "image-split", opts: (o) => ({ ops: [], mode: "frames", format: o.format, quality: 92 }) },
  checks: [
    "a three-frame GIF gives three pictures of the right size (engine test mosaic_and_gif)",
    "edge: frame names carry each frame's time (engine job)",
    "invalid: a damaged GIF is refused with a clear message (engine)",
  ],
});
