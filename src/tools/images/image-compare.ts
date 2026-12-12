import { imageTool } from "../_lib/imagetool";

export default imageTool({
  id: "image-compare",
  name: "Image Compare",
  keywords: ["compare two images", "find differences between pictures", "image diff", "are two photos the same"],
  about:
    "Compare two pictures: how similar they are (SSIM and PSNR), what share of pixels changed, and a picture of the first one with every change marked in red. Handy for design checks, screenshots and spotting edits.",
  suffix: "",
  file: { hint: "Pick exactly two pictures: the original first.", noun: ["picture", "pictures"], many: true },
  job: { tool: "image-compare", opts: () => ({}) },
  checks: [
    "the same picture twice is reported as pixel for pixel the same (engine test compare_same_and_different)",
    "edge: a changed corner is marked in red in the difference picture (engine test)",
    "invalid: one picture alone is refused with 'Pick exactly two' (engine job)",
  ],
});
