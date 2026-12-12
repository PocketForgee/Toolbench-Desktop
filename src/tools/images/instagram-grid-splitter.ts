import { own } from "../_lib/graphic";
import { splitTool } from "../_lib/imagetool";

type Opt = { rows: number; tile: "1:1" | "4:5" | "3:4" };

const RATIO = { "1:1": [1, 1], "4:5": [4, 5], "3:4": [3, 4] } as const;

export default splitTool<Opt>({
  id: "instagram-grid-splitter",
  name: "Instagram Grid Splitter",
  keywords: ["instagram grid", "split photo for instagram profile", "giant square instagram", "3x3 grid post"],
  about:
    "Split one picture into 3 tiles per row for a giant picture across your Instagram profile grid. Post them from the highest number down, so the last tile you post sits top left. The profile grid now shows tiles at 3:4, so choose that unless you want square posts.",
  suffix: "",
  checks: [
    "the photo is cropped to 3 × rows tiles of the chosen shape, then cut (engine test split_and_icons)",
    "edge: tile names carry the posting order (engine job)",
    "invalid: a file that isn't a picture is skipped with a clear message (engine test)",
  ],
  options: {
    defaults: { rows: 3, tile: "3:4" },
    fields: [
      {
        key: "rows",
        label: "Rows",
        type: "chips",
        choices: [
          [1, "1"],
          [2, "2"],
          [3, "3"],
          [4, "4"],
          [5, "5"],
        ],
      },
      {
        key: "tile",
        label: "Tile shape",
        type: "segmented",
        choices: [
          ["3:4", "3:4 (grid)"],
          ["4:5", "4:5"],
          ["1:1", "Square"],
        ],
      },
    ],
  },
  ops: (o) => {
    const [w, h] = own(RATIO, o.tile) ?? RATIO["3:4"];
    return [
      { op: "ratio", w: 3 * w, h: o.rows * h },
      {
        op: "resize",
        width: 3 * 1080,
        height: Math.round((o.rows * h * 3 * 1080) / (3 * w)),
        fit: "exact",
        enlarge: true,
      },
    ];
  },
  grid: (o) => ({ rows: o.rows, cols: 3 }),
  encode: () => ({ format: "jpg", quality: 92 }),
});
