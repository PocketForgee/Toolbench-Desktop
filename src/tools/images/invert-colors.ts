import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { format: OutFormat };

export default imageTool<Opt>({
  id: "invert-colors",
  name: "Invert Colors",
  keywords: ["invert colors", "negative image", "reverse colours", "photo negative"],
  about: "Turn pictures into their negative: black becomes white, blue becomes orange.",
  suffix: "-inverted",
  options: { defaults: { format: "same" }, fields: [FORMAT_FIELD] },
  ops: () => [{ op: "invert" }],
});
