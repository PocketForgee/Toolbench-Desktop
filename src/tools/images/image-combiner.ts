import { composeTool, OUT_FIELD } from "../_lib/imagetool";

type Opt = {
  how: "grid" | "row" | "column";
  cols: number;
  size: number;
  gap: number;
  bg: string;
  format: "jpg" | "png" | "webp";
};

export default composeTool<Opt>({
  id: "image-combiner",
  name: "Image Combiner",
  keywords: ["combine images", "merge photos into one", "put pictures together", "join images"],
  about: "Combine several pictures into one: in a grid, in a row or in a column, with an even gap.",
  suffix: "",
  out: "combined",
  checks: [
    "five photos in an automatic grid make 3 × 2 cells (engine test grid_and_sheet_sizes)",
    "edge: a row or column scales photos to line up (engine test stitch_matches_widths)",
    "invalid: no photos picked says so (engine test)",
  ],
  options: {
    defaults: { how: "grid", cols: 0, size: 800, gap: 12, bg: "#ffffff", format: "jpg" },
    fields: [
      {
        key: "how",
        label: "Arrange",
        type: "segmented",
        choices: [
          ["grid", "Grid"],
          ["row", "Row"],
          ["column", "Column"],
        ],
      },
      {
        key: "cols",
        label: "Columns",
        type: "chips",
        choices: [
          [0, "Auto"],
          [2, "2"],
          [3, "3"],
          [4, "4"],
          [5, "5"],
        ],
        when: (o) => o.how === "grid",
      },
      {
        key: "size",
        label: "Cell size",
        type: "chips",
        choices: [
          [400, "400"],
          [800, "800"],
          [1200, "1200"],
        ],
        when: (o) => o.how === "grid",
      },
      {
        key: "gap",
        label: "Gap",
        type: "chips",
        choices: [
          [0, "None"],
          [12, "12 px"],
          [24, "24 px"],
          [48, "48 px"],
        ],
      },
      { key: "bg", label: "Background", type: "color" },
      OUT_FIELD,
    ],
  },
  layout: (o) =>
    o.how === "grid"
      ? { kind: "grid", cols: o.cols, cellW: o.size, cellH: o.size, gap: o.gap, bg: o.bg, cover: false }
      : { kind: "stitch", vertical: o.how === "column", gap: o.gap, bg: o.bg, size: 0 },
  encode: (o) => ({ format: o.format, bg: o.bg }),
});
