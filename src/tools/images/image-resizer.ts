import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = {
  mode: "fit" | "exact" | "cover" | "percent";
  width: number;
  height: number;
  percent: number;
  format: OutFormat;
};

export default imageTool<Opt>({
  id: "image-resizer",
  name: "Image Resizer",
  keywords: ["resize image", "change image size", "photo resizer", "scale picture"],
  about:
    "Change a picture's size in pixels: fit inside a box, set an exact size, fill and crop, or scale by a percentage.",
  suffix: "-resized",
  options: {
    defaults: { mode: "fit", width: 1280, height: 0, percent: 50, format: "same" },
    fields: [
      {
        key: "mode",
        label: "How",
        type: "segmented",
        choices: [
          ["fit", "Fit inside"],
          ["exact", "Exact"],
          ["cover", "Fill and crop"],
          ["percent", "Percent"],
        ],
      },
      {
        key: "width",
        label: "Width (0 = any)",
        type: "number",
        min: 0,
        max: 16384,
        unit: "px",
        when: (o) => o.mode !== "percent",
      },
      {
        key: "height",
        label: "Height (0 = any)",
        type: "number",
        min: 0,
        max: 16384,
        unit: "px",
        when: (o) => o.mode !== "percent",
      },
      { key: "percent", label: "Scale", type: "slider", min: 5, max: 400, when: (o) => o.mode === "percent" },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [{ op: "resize", width: o.width, height: o.height, fit: o.mode, percent: o.percent, enlarge: true }],
});
