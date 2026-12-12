import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { size: number; format: OutFormat };

export default imageTool<Opt>({
  id: "pixelate-image",
  name: "Pixelate Image",
  keywords: ["pixelate", "mosaic effect", "blocky image", "pixel blur"],
  about: "Turn the whole picture into big square blocks.",
  suffix: "-pixelated",
  options: {
    defaults: { size: 3, format: "same" },
    fields: [{ key: "size", label: "Block size", type: "slider", min: 1, max: 20 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "pixelate", size: o.size }],
});
