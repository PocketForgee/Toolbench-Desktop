import { imageTool } from "../_lib/imagetool";

type Opt = { cols: number; ramp: string; invert: boolean };

const RAMPS: [string, string][] = [
  ["@%#*+=-:. ", "Classic (10 tones)"],
  ["$@B%8&WM#*oahkbdpqwmZO0QLCJUYXzcvunxrjft/\\|()1{}[]?-_+~<>i!lI;:,\"^`'. ", "Detailed (70 tones)"],
  ["█▓▒░ ", "Blocks"],
  ["@. ", "Bold (3 tones)"],
];

export default imageTool<Opt>({
  id: "image-to-ascii-art",
  name: "Image to ASCII Art",
  keywords: ["ascii art from photo", "text art generator", "picture made of characters", "image to text art"],
  about:
    "Redraw a picture with letters and symbols. The text is ready to copy into a chat, a code comment or a README, and is also saved as a .txt file. Use a monospaced font to view it; turn on Invert for light text on a dark screen.",
  suffix: "",
  options: {
    defaults: { cols: 80, ramp: RAMPS[0]![0], invert: false },
    fields: [
      {
        key: "cols",
        label: "Width in characters",
        type: "chips",
        choices: [
          [40, "40"],
          [60, "60"],
          [80, "80"],
          [120, "120"],
          [160, "160"],
        ],
      },
      { key: "ramp", label: "Characters", type: "select", choices: RAMPS },
      { key: "invert", label: "Invert (for dark screens)", type: "toggle" },
    ],
  },
  job: {
    tool: "image-info",
    opts: (o) => ({ mode: "ascii", cols: o.cols, ramp: o.ramp, invert: o.invert }),
    // One picture: just the art. Several: each under its name.
    text: (t) => (t.match(/^## /gm)?.length === 1 ? t.replace(/^## .*\n/, "") : t),
  },
  checks: [
    "a half black, half white picture draws dark then light characters (engine test ascii_shape_and_tones)",
    "edge: rows are halved because letters are twice as tall as wide (engine test)",
    "invalid: a width under 10 characters is refused (engine test)",
  ],
});
