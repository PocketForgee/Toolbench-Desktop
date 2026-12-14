import { BOX_FIELDS, box, FORMAT_FIELD, imageTool, type BoxOpt, type OutFormat, boxStage } from "../_lib/imagetool";

type Opt = BoxOpt & { format: OutFormat };

export default imageTool<Opt>({
  id: "remove-watermark-from-image",
  name: "Remove Watermark from Image",
  keywords: ["remove watermark", "remove date stamp from photo", "erase logo from picture", "remove text from image"],
  about:
    "Erase a small mark from your own photo (a date stamp, a logo, a speck) by filling the box from the pixels around it. Works best on sky, walls and other plain areas; it can't rebuild detail hidden under a big mark. Only remove marks from pictures you have the right to edit.",
  stage: boxStage<Opt>(),
  suffix: "-clean",
  options: {
    defaults: { x: 75, y: 88, w: 22, h: 8, format: "same" },
    fields: [...BOX_FIELDS, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "inpaint", ...box(o) }],
});
