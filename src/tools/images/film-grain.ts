import { FORMAT_FIELD, imageTool, type OutFormat, pct } from "../_lib/imagetool";

type Opt = { amount: number; format: OutFormat };

export default imageTool<Opt>({
  id: "film-grain",
  name: "Film Grain",
  keywords: ["film grain", "add noise", "analog film look", "grainy photo"],
  about: "Add fine film grain to photos for an analogue look.",
  suffix: "-grain",
  options: {
    defaults: { amount: 35, format: "same" },
    fields: [{ key: "amount", label: "Grain", type: "slider", min: 0, max: 100 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "grain", amount: pct(o.amount) }],
});
