import { own } from "../_lib/graphic";
import { splitTool } from "../_lib/imagetool";

type Opt = { slides: number; shape: "4:5" | "1:1" | "3:4" };

const RATIO = { "4:5": [4, 5], "1:1": [1, 1], "3:4": [3, 4] } as const;

export default splitTool<Opt>({
  id: "panorama-carousel-splitter",
  name: "Panorama Carousel Splitter",
  keywords: ["panorama carousel", "seamless instagram carousel", "split panorama into slides", "swipeable panorama"],
  about:
    "Cut a wide panorama into slides for a seamless swipe carousel on Instagram or LinkedIn: each slide is 1080 px wide, and together they join edge to edge.",
  suffix: "",
  checks: [
    "the panorama is cropped to slides × the slide shape, then cut into equal slides (engine test split_and_icons)",
    "edge: slides are numbered in swipe order (engine job)",
    "invalid: a file that isn't a picture is skipped with a clear message (engine test)",
  ],
  options: {
    defaults: { slides: 3, shape: "4:5" },
    fields: [
      {
        key: "slides",
        label: "Slides",
        type: "chips",
        choices: [
          [2, "2"],
          [3, "3"],
          [4, "4"],
          [5, "5"],
          [6, "6"],
          [8, "8"],
          [10, "10"],
        ],
      },
      {
        key: "shape",
        label: "Slide shape",
        type: "segmented",
        choices: [
          ["4:5", "Portrait 4:5"],
          ["1:1", "Square"],
          ["3:4", "3:4"],
        ],
      },
    ],
  },
  ops: (o) => {
    const [w, h] = own(RATIO, o.shape) ?? RATIO["4:5"];
    return [
      { op: "ratio", w: o.slides * w, h },
      { op: "resize", width: o.slides * 1080, height: Math.round((1080 * h) / w), fit: "exact", enlarge: true },
    ];
  },
  grid: (o) => ({ rows: 1, cols: o.slides }),
  encode: () => ({ format: "jpg", quality: 92 }),
});
