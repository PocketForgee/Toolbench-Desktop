import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { format: OutFormat };

export default imageTool<Opt>({
  id: "color-blindness-check-image",
  name: "Color Blindness Check (Image)",
  keywords: [
    "check chart for color blindness",
    "colour blind accessibility check",
    "is my design colorblind safe",
    "cvd check",
  ],
  about:
    "Check a chart, map or design for colour-blind readers in one picture: top left as made, top right red-blind (protanopia), bottom left green-blind (deuteranopia), bottom right blue-blind (tritanopia). If two colours that carry meaning look the same in any quarter, change one of them.",
  suffix: "-cvd-check",
  options: { defaults: { format: "png" }, fields: [FORMAT_FIELD] },
  ops: () => [{ op: "cvdSheet" }],
});
