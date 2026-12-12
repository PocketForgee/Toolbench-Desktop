import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { format: OutFormat };

export default imageTool<Opt>({
  id: "auto-enhance",
  name: "Auto Enhance",
  keywords: ["auto enhance", "fix dull photo", "one tap fix", "auto levels"],
  about: "Fix dull, hazy or dark photos in one step: stretch the levels, add a little colour and crispness.",
  suffix: "-enhanced",
  options: { defaults: { format: "same" }, fields: [FORMAT_FIELD] },
  ops: () => [
    { op: "autoLevels" },
    { op: "adjust", brightness: 0, contrast: 0.06, saturation: 0.12 },
    { op: "sharpen", amount: 0.4 },
  ],
});
