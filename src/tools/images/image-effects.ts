import { FORMAT_FIELD, imageTool, type Op, type OutFormat } from "../_lib/imagetool";

const EFFECTS: Record<string, Op[]> = {
  sketch: [{ op: "sketch" }],
  emboss: [{ op: "emboss" }],
  edges: [{ op: "edges" }],
  halftone: [{ op: "halftone", size: 1.5 }],
  pixel: [
    { op: "pixelate", size: 2 },
    { op: "palette", colors: 16 },
  ],
  poster: [{ op: "posterize", levels: 4 }],
  solarize: [{ op: "solarize", level: 128 }],
  negative: [{ op: "invert" }],
  pop: [
    { op: "posterize", levels: 3 },
    { op: "adjust", brightness: 0, contrast: 0.2, saturation: 0.8 },
  ],
};

type Opt = { effect: string; format: OutFormat };

export default imageTool<Opt>({
  id: "image-effects",
  name: "Image Effects",
  keywords: ["photo effects", "art effects", "artistic photo", "pop art"],
  about:
    "Artistic effects for photos: sketch, emboss, outline, halftone, pixel art, poster, pop art, solarise and negative.",
  suffix: "-effect",
  options: {
    defaults: { effect: "sketch", format: "same" },
    fields: [
      {
        key: "effect",
        label: "Effect",
        type: "select",
        choices: [
          ["sketch", "Pencil sketch"],
          ["emboss", "Emboss"],
          ["edges", "Outline"],
          ["halftone", "Halftone dots"],
          ["pixel", "Pixel art"],
          ["poster", "Poster"],
          ["pop", "Pop art"],
          ["solarize", "Solarise"],
          ["negative", "Negative"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => (Object.hasOwn(EFFECTS, o.effect) ? EFFECTS[o.effect]! : EFFECTS.sketch!),
});
