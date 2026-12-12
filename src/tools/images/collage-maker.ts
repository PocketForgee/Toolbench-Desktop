import { composeTool, OUT_FIELD } from "../_lib/imagetool";

type Opt = {
  shape: "1:1" | "4:5" | "9:16" | "16:9";
  cols: number;
  gap: number;
  bg: string;
  format: "jpg" | "png" | "webp";
};

const SIZE: Record<Opt["shape"], [number, number]> = {
  "1:1": [2160, 2160],
  "4:5": [2160, 2700],
  "9:16": [2160, 3840],
  "16:9": [3840, 2160],
};

export default composeTool<Opt>({
  id: "collage-maker",
  name: "Collage Maker",
  keywords: ["photo collage", "collage maker", "photo grid for instagram", "picture collage"],
  about:
    "Make a photo collage in the shape you'll post (square, portrait, story or wide): photos fill equal tiles with an even border. Order the photos by picking them in order.",
  suffix: "",
  out: "collage",
  checks: [
    "tiles fill the chosen shape (engine test grid_and_sheet_sizes)",
    "edge: photos are cropped to fill each tile, centred (engine)",
    "invalid: no photos picked says so (engine test)",
  ],
  options: {
    defaults: { shape: "1:1", cols: 0, gap: 2, bg: "#ffffff", format: "jpg" },
    fields: [
      {
        key: "shape",
        label: "Shape",
        type: "segmented",
        choices: [
          ["1:1", "Square"],
          ["4:5", "Portrait"],
          ["9:16", "Story"],
          ["16:9", "Wide"],
        ],
      },
      {
        key: "cols",
        label: "Columns",
        type: "chips",
        choices: [
          [0, "Auto"],
          [1, "1"],
          [2, "2"],
          [3, "3"],
          [4, "4"],
        ],
      },
      { key: "gap", label: "Border", type: "slider", min: 0, max: 6 },
      { key: "bg", label: "Border colour", type: "color" },
      OUT_FIELD,
    ],
  },
  // shortcut: equal tiles only; free layouts belong to the Photo Editor studio.
  layout: (o) => {
    const [W, H] = SIZE[o.shape] ?? SIZE["1:1"];
    return {
      kind: "grid",
      cols: o.cols,
      cellW: W,
      cellH: H,
      gap: Math.round((o.gap / 100) * W),
      bg: o.bg,
      cover: true,
      fitTo: [W, H],
    };
  },
  encode: (o) => ({ format: o.format, bg: o.bg, quality: 90 }),
});
