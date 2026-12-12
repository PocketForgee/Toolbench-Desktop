import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { deg: number; format: OutFormat };

export default imageTool<Opt>({
  id: "hue-shift",
  name: "Hue Shift",
  keywords: ["hue shift", "change colors", "rotate hue", "recolor photo"],
  about: "Turn every colour round the colour wheel: reds become greens, blues become reds.",
  suffix: "-hue",
  options: {
    defaults: { deg: 120, format: "same" },
    fields: [{ key: "deg", label: "Turn by (degrees)", type: "slider", min: -180, max: 180 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "hue", deg: o.deg }],
});
