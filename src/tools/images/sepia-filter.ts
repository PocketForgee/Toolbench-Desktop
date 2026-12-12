import { FORMAT_FIELD, imageTool, type OutFormat, pct } from "../_lib/imagetool";

type Opt = { amount: number; format: OutFormat };

export default imageTool<Opt>({
  id: "sepia-filter",
  name: "Sepia Filter",
  keywords: ["sepia", "old photo effect", "vintage brown tone", "antique photo"],
  about: "Give photos the warm brown tone of old prints.",
  suffix: "-sepia",
  options: {
    defaults: { amount: 100, format: "same" },
    fields: [{ key: "amount", label: "Strength", type: "slider", min: 0, max: 100 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "sepia", amount: pct(o.amount) }],
});
