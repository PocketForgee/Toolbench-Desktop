import { composeTool, OUT_FIELD } from "../_lib/imagetool";

type Opt = { cols: number; tile: number; tint: number; format: "jpg" | "png" | "webp" };

export default composeTool<Opt>({
  id: "photo-mosaic",
  name: "Photo Mosaic",
  keywords: ["photo mosaic", "picture made of pictures", "mosaic from photos", "image mosaic maker"],
  about:
    "Rebuild one photo out of many small ones: pick the main photo first, then the photos to build it from (the more and the more varied, the better). Each tile is the photo closest in colour, nudged towards the colour it stands for.",
  suffix: "",
  out: "mosaic",
  file: { hint: "Pick the main photo first, then the tile photos (20 or more works best)." },
  checks: [
    "a 10-column mosaic of 8 px tiles from an 80×60 photo is 80×64 (engine test mosaic_and_gif)",
    "edge: a single photo is built from copies of itself (engine)",
    "invalid: no photos picked says so (engine test)",
  ],
  options: {
    defaults: { cols: 60, tile: 48, tint: 30, format: "jpg" },
    fields: [
      {
        key: "cols",
        label: "Tiles across",
        type: "chips",
        choices: [
          [30, "30"],
          [60, "60"],
          [90, "90"],
          [120, "120"],
        ],
      },
      {
        key: "tile",
        label: "Tile size",
        type: "chips",
        choices: [
          [24, "24 px"],
          [48, "48 px"],
          [72, "72 px"],
        ],
      },
      {
        key: "tint",
        label: "Colour match",
        type: "slider",
        min: 0,
        max: 80,
        ends: ["Photos as they are", "Closer to the picture"],
      },
      OUT_FIELD,
    ],
  },
  layout: (o) => ({ kind: "mosaic", cols: o.cols, tile: o.tile, tint: o.tint / 100 }),
  encode: (o) => ({ format: o.format, quality: 88 }),
});
