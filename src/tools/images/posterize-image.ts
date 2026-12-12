import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { levels: number; format: OutFormat };

export default imageTool<Opt>({
  id: "posterize-image",
  name: "Posterize Image",
  keywords: ["posterize", "reduce colours", "poster effect", "flat colour photo"],
  about: "Cut each colour channel to a few levels for a flat, poster-like look.",
  suffix: "-poster",
  options: {
    defaults: { levels: 4, format: "same" },
    fields: [{ key: "levels", label: "Levels per colour", type: "slider", min: 2, max: 16 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "posterize", levels: o.levels }],
});
