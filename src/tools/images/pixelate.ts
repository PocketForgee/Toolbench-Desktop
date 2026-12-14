import {
  BOX_DEFAULTS,
  BOX_FIELDS,
  box,
  FORMAT_FIELD,
  imageTool,
  type BoxOpt,
  type OutFormat,
  boxStage,
} from "../_lib/imagetool";

type Opt = BoxOpt & { where: "box" | "all"; size: number; format: OutFormat };

export default imageTool<Opt>({
  id: "pixelate",
  name: "Pixelate",
  keywords: ["pixelate face", "pixelate part of image", "mosaic censor", "hide number plate"],
  about: "Pixelate a part of a photo (a face, a number plate, an address) or the whole picture into square blocks.",
  stage: boxStage<Opt>(),
  suffix: "-pixelated",
  options: {
    defaults: { where: "box", size: 8, ...BOX_DEFAULTS, format: "same" },
    fields: [
      {
        key: "where",
        label: "Pixelate",
        type: "segmented",
        choices: [
          ["box", "A box"],
          ["all", "Whole photo"],
        ],
      },
      ...BOX_FIELDS.map((f) => ({ ...f, when: (o: Record<string, unknown>) => o.where === "box" })),
      { key: "size", label: "Block size", type: "slider", min: 1, max: 30 },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => {
    const px = { op: "pixelate", size: o.size };
    return o.where === "all" ? [px] : [{ op: "region", ...box(o), ops: [px] }];
  },
});
