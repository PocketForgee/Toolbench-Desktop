import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { strength: number; format: OutFormat };

export default imageTool<Opt>({
  id: "image-denoise",
  name: "Image Denoise",
  keywords: ["denoise", "remove noise", "grainy photo fix", "noise reduction"],
  about: "Clean speckle and grain from photos while keeping edges (a median filter).",
  suffix: "-clean",
  options: {
    defaults: { strength: 1, format: "same" },
    fields: [
      {
        key: "strength",
        label: "Strength",
        type: "segmented",
        choices: [
          [1, "Light"],
          [2, "Medium"],
          [3, "Strong"],
        ],
      },
      FORMAT_FIELD,
    ],
  },
  ops: (o) => [{ op: "denoise", strength: o.strength }],
});
