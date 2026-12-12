import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { level: number; format: OutFormat };

export default imageTool<Opt>({
  id: "solarize",
  name: "Solarize",
  keywords: ["solarize", "sabattier effect", "psychedelic photo", "partial negative"],
  about: "Invert only the brightest parts of a photo, for the darkroom solarisation look.",
  suffix: "-solarized",
  options: {
    defaults: { level: 128, format: "same" },
    fields: [{ key: "level", label: "Invert above brightness", type: "slider", min: 0, max: 254 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "solarize", level: o.level }],
});
