import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { size: number; colors: number; format: OutFormat };

export default imageTool<Opt>({
  id: "pixel-art-converter",
  name: "Pixel Art Converter",
  keywords: ["pixel art", "8 bit photo", "retro game look", "pixelate with palette"],
  about: "Turn a photo into pixel art: big pixels and a small palette of colours.",
  suffix: "-pixel",
  options: {
    defaults: { size: 2, colors: 16, format: "same" },
    fields: [
      { key: "size", label: "Pixel size", type: "slider", min: 1, max: 10 },
      {
        key: "colors",
        label: "Colours",
        type: "chips",
        choices: [
          [4, "4"],
          [8, "8"],
          [16, "16"],
          [32, "32"],
          [64, "64"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [
    { op: "pixelate", size: o.size },
    { op: "palette", colors: o.colors },
  ],
});
