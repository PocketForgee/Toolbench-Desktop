import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { format: OutFormat };

export default imageTool<Opt>({
  id: "grayscale-image",
  name: "Grayscale Image",
  keywords: ["grayscale", "black and white photo", "remove color", "monochrome"],
  about: "Turn photos black and white (grayscale), weighted the way eyes see brightness.",
  suffix: "-gray",
  options: { defaults: { format: "same" }, fields: [FORMAT_FIELD] },
  ops: () => [{ op: "gray" }],
});
