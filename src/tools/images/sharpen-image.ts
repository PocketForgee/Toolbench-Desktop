import { FORMAT_FIELD, imageTool, type OutFormat, pct } from "../_lib/imagetool";

type Opt = { amount: number; format: OutFormat };

export default imageTool<Opt>({
  id: "sharpen-image",
  name: "Sharpen Image",
  keywords: ["sharpen", "unsharp mask", "crisp photo", "enhance detail"],
  about: "Make soft photos crisper (an unsharp mask). Too much shows halos, so go gently.",
  suffix: "-sharp",
  options: {
    defaults: { amount: 40, format: "same" },
    fields: [{ key: "amount", label: "Strength", type: "slider", min: 0, max: 100 }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "sharpen", amount: pct(o.amount) * 3 }],
});
