import { imageTool } from "../_lib/imagetool";

type Opt = { size: number };

export default imageTool<Opt>({
  id: "image-to-ico",
  name: "Image to ICO",
  keywords: ["image to ico", "png to ico", "make icon file", "windows icon"],
  about: "Make a Windows .ico icon from any picture, at the size you choose (16 to 256 pixels, square).",
  suffix: "-icon",
  options: {
    defaults: { size: 256 },
    fields: [
      {
        key: "size",
        label: "Size",
        type: "chips",
        choices: [
          [16, "16"],
          [32, "32"],
          [48, "48"],
          [64, "64"],
          [128, "128"],
          [256, "256"],
        ],
      },
    ],
  },
  ops: (o) => [
    { op: "ratio", w: 1, h: 1 },
    { op: "resize", width: o.size, height: o.size, fit: "exact" },
  ],
  encode: () => ({ format: "ico" }),
});
