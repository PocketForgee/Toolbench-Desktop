import { composeTool } from "../_lib/imagetool";

type Opt = { size: number; cols: number; pad: number };

export default composeTool<Opt>({
  id: "sprite-sheet-generator",
  name: "Sprite Sheet Generator",
  keywords: ["sprite sheet", "texture atlas", "game sprites in one image", "css sprite"],
  about:
    "Pack frames or icons into one sprite sheet for games and CSS: equal square cells in rows, on a transparent background, in the order you pick them. Each image is fitted into its cell without cropping.",
  suffix: "",
  out: "spritesheet",
  file: { hint: "Pick the frames in order." },
  checks: [
    "cells are the chosen size, columns as chosen (engine test grid_and_sheet_sizes)",
    "edge: the background stays transparent in PNG (engine)",
    "invalid: no frames picked says so (engine test)",
  ],
  options: {
    defaults: { size: 64, cols: 8, pad: 0 },
    fields: [
      {
        key: "size",
        label: "Cell size",
        type: "chips",
        choices: [
          [16, "16"],
          [32, "32"],
          [64, "64"],
          [128, "128"],
          [256, "256"],
        ],
      },
      {
        key: "cols",
        label: "Columns",
        type: "chips",
        choices: [
          [0, "Auto"],
          [4, "4"],
          [8, "8"],
          [10, "10"],
          [16, "16"],
        ],
      },
      {
        key: "pad",
        label: "Padding",
        type: "chips",
        choices: [
          [0, "None"],
          [1, "1 px"],
          [2, "2 px"],
          [4, "4 px"],
        ],
      },
    ],
  },
  layout: (o) => ({
    kind: "grid",
    cols: o.cols,
    cellW: o.size,
    cellH: o.size,
    gap: o.pad,
    bg: "transparent",
    cover: false,
  }),
  encode: () => ({ format: "png" }),
});
