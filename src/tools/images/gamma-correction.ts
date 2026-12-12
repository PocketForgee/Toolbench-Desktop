import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { gamma: number; format: OutFormat };

export default imageTool<Opt>({
  id: "gamma-correction",
  name: "Gamma Correction",
  keywords: ["gamma correction", "brighten shadows", "midtone brightness", "fix dark photo"],
  about: "Lift or deepen the midtones without clipping the blacks and whites. Above 1 brightens.",
  suffix: "-gamma",
  options: {
    defaults: { gamma: 1.4, format: "same" },
    fields: [{ key: "gamma", label: "Gamma", type: "number", min: 0.2, max: 5, step: 0.1 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "gamma", gamma: o.gamma }],
});
