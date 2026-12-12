import { imageTool } from "../_lib/imagetool";

type Opt = { radius: number; format: "png" | "webp" };

export default imageTool<Opt>({
  id: "rounded-corners",
  name: "Rounded Corners",
  keywords: ["rounded corners", "round image corners", "rounded rectangle photo", "soft corners"],
  about: "Round the corners of pictures, with transparent corners outside the curve.",
  suffix: "-rounded",
  options: {
    defaults: { radius: 8, format: "png" },
    fields: [
      { key: "radius", label: "Corner size", type: "slider", min: 1, max: 50 },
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
  ops: (o) => [{ op: "round", radius: o.radius }],
});
