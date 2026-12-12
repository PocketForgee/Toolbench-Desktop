import { imageTool } from "../_lib/imagetool";

type Opt = { dpi: number; format: "same" | "jpg" | "png" };

export default imageTool<Opt>({
  id: "image-dpi-changer",
  name: "Image DPI Changer",
  keywords: ["change dpi", "300 dpi", "image resolution for print", "set ppi"],
  about:
    "Set the DPI (print resolution) written in JPG and PNG files, for forms and printers that ask for 300 DPI. The pixels don't change.",
  suffix: "-dpi",
  options: {
    defaults: { dpi: 300, format: "same" },
    fields: [
      {
        key: "dpi",
        label: "DPI",
        type: "chips",
        choices: [
          [72, "72"],
          [96, "96"],
          [150, "150"],
          [200, "200"],
          [300, "300"],
          [600, "600"],
        ],
      },
      {
        key: "format",
        label: "Save as",
        type: "segmented",
        choices: [
          ["same", "Same"],
          ["jpg", "JPG"],
          ["png", "PNG"],
        ],
      },
    ],
  },
  ops: () => [],
  encode: (o) => ({ format: o.format, dpi: o.dpi, quality: 95 }),
});
