import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { format: OutFormat };

export default imageTool<Opt>({
  id: "emboss-effect",
  name: "Emboss Effect",
  keywords: ["emboss", "relief effect", "stamped metal look", "3d emboss"],
  about: "Turn a photo into a grey relief, as if pressed into metal, lit from the top left.",
  suffix: "-emboss",
  options: { defaults: { format: "same" }, fields: [FORMAT_FIELD] },
  ops: () => [{ op: "emboss" }],
});
