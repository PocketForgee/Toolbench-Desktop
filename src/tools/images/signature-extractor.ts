import { imageTool } from "../_lib/imagetool";

type Opt = { level: number; ink: string; format: "png" | "webp" };

export default imageTool<Opt>({
  id: "signature-extractor",
  name: "Signature Extractor",
  keywords: ["signature extractor", "transparent signature", "sign on paper to png", "digital signature image"],
  about:
    "Lift a signature from a photo of paper: the paper becomes transparent and the ink stays, optionally recoloured.",
  suffix: "-signature",
  options: {
    defaults: { level: 150, ink: "#1a237e", format: "png" },
    fields: [
      { key: "level", label: "Paper brightness", type: "slider", min: 60, max: 240, ends: ["Keep less", "Keep more"] },
      {
        key: "ink",
        label: "Ink colour",
        type: "select",
        choices: [
          ["", "As written"],
          ["#000000", "Black"],
          ["#1a237e", "Blue"],
        ],
      },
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
  ops: (o) => [{ op: "autoLevels" }, { op: "ink", level: o.level, color: o.ink }],
});
