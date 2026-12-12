import { imageTool } from "../_lib/imagetool";

export default imageTool({
  id: "image-histogram",
  name: "Image Histogram",
  keywords: ["histogram of photo", "check exposure", "rgb histogram", "clipped highlights"],
  about:
    "See how a photo's tones are spread: a chart of red, green, blue and brightness, plus a plain reading of the exposure: clipped shadows or highlights, too dark, too bright or flat.",
  suffix: "",
  job: { tool: "image-info", opts: () => ({ mode: "histogram" }) },
  checks: [
    "a dark photo is read as dark, with a 512-wide chart (engine test histogram_reads_a_dark_photo)",
    "edge: transparent pixels are not counted (engine test)",
    "invalid: a file that isn't a picture is skipped with a clear message (engine test)",
  ],
});
