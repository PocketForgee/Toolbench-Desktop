import { imageTool } from "../_lib/imagetool";

type Opt = { kb: number; format: "jpg" | "webp" };

export default imageTool<Opt>({
  id: "compress-image-to-target-size-20-50-100-kb",
  name: "Compress Image to Target Size (20/50/100 KB)",
  keywords: ["compress to 50 kb", "reduce image to 20 kb", "image under 100kb", "target file size"],
  about:
    "Shrink a photo until it is under a size limit such as 20, 50 or 100 KB, keeping the best quality that fits. It lowers quality first, then the size.",
  suffix: "-small",
  options: {
    defaults: { kb: 50, format: "jpg" },
    fields: [
      {
        key: "kb",
        label: "At most",
        type: "chips",
        choices: [
          [10, "10 KB"],
          [20, "20 KB"],
          [50, "50 KB"],
          [100, "100 KB"],
          [200, "200 KB"],
          [500, "500 KB"],
          [1024, "1 MB"],
        ],
      },
      {
        key: "format",
        label: "Save as",
        type: "segmented",
        choices: [
          ["jpg", "JPG"],
          ["webp", "WebP"],
        ],
      },
    ],
  },
  ops: () => [],
  encode: (o) => ({ format: o.format, targetKb: o.kb, quality: 95 }),
});
