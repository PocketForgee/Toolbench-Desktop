import { imageTool } from "../_lib/imagetool";

type Opt = { format: "png" | "webp" };

export default imageTool<Opt>({
  id: "circle-crop",
  name: "Circle Crop",
  keywords: ["circle crop", "round profile picture", "crop to circle", "circular avatar"],
  about: "Cut a circle from the middle of each picture, with a transparent outside: ready for profile pictures.",
  suffix: "-circle",
  options: {
    defaults: { format: "png" },
    fields: [
      {
        key: "format",
        label: "Save as",
        type: "segmented",
        choices: [
          ["png", "PNG"],
          ["webp", "WebP"],
        ],
      },
    ],
  },
  ops: () => [{ op: "circle" }],
});
