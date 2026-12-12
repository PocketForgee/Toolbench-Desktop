import { splitTool, FORMAT_FIELD, type OutFormat } from "../_lib/imagetool";

type Opt = { rows: number; cols: number; format: OutFormat };

export default splitTool<Opt>({
  id: "image-splitter",
  name: "Image Splitter",
  keywords: ["split image", "cut image into pieces", "image grid cutter", "divide picture into tiles"],
  about: "Cut a picture into equal tiles, from 2 up to 20 × 20, numbered left to right, top to bottom.",
  suffix: "",
  checks: [
    "three tiles across a 301 px photo add up to its width exactly (engine test split_and_icons)",
    "edge: uneven sizes share the leftover pixels (engine test)",
    "invalid: a single tile (1 × 1) is refused (engine test)",
  ],
  options: {
    defaults: { rows: 2, cols: 2, format: "same" },
    fields: [
      { key: "rows", label: "Rows", type: "number", min: 1, max: 20 },
      { key: "cols", label: "Columns", type: "number", min: 1, max: 20 },
      FORMAT_FIELD,
    ],
  },
  grid: (o) => ({ rows: o.rows, cols: o.cols }),
  encode: (o) => ({ format: o.format }),
});
