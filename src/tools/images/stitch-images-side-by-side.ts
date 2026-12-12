import { composeTool, OUT_FIELD } from "../_lib/imagetool";

type Opt = { gap: number; bg: string; height: number; format: "jpg" | "png" | "webp" };

export default composeTool<Opt>({
  id: "stitch-images-side-by-side",
  name: "Stitch Images (Side by Side)",
  keywords: ["images side by side", "before and after photo", "join photos horizontally", "combine two pictures"],
  about:
    "Put photos next to each other in one image, like a before-and-after. Each is scaled to the same height so they line up.",
  suffix: "",
  out: "side-by-side",
  checks: [
    "a 100×50 and a 200×200 photo make a 150×50 strip (engine test stitch_matches_widths)",
    "edge: a set height scales every photo to it (engine)",
    "invalid: no photos picked says so (engine test)",
  ],
  options: {
    defaults: { gap: 8, bg: "#ffffff", height: 0, format: "jpg" },
    fields: [
      {
        key: "height",
        label: "Height",
        type: "chips",
        choices: [
          [0, "Shortest photo"],
          [720, "720"],
          [1080, "1080"],
          [2160, "2160"],
        ],
      },
      {
        key: "gap",
        label: "Gap between",
        type: "chips",
        choices: [
          [0, "None"],
          [8, "8 px"],
          [16, "16 px"],
          [32, "32 px"],
        ],
      },
      { key: "bg", label: "Gap colour", type: "color" },
      OUT_FIELD,
    ],
  },
  layout: (o) => ({ kind: "stitch", vertical: false, gap: o.gap, bg: o.bg, size: o.height }),
  encode: (o) => ({ format: o.format, bg: o.bg }),
});
