import { FORMAT_FIELD, imageTool, type OutFormat } from "../_lib/imagetool";

type Opt = { dark: boolean; format: OutFormat };

export default imageTool<Opt>({
  id: "edge-detection",
  name: "Edge Detection",
  keywords: ["edge detection", "find edges", "outline image", "sobel filter"],
  about: "Find the outlines in a picture (the Sobel method): bright lines where brightness changes sharply.",
  suffix: "-edges",
  options: {
    defaults: { dark: false, format: "same" },
    fields: [{ key: "dark", label: "Dark lines on white", type: "toggle" }, FORMAT_FIELD],
  },
  ops: (o) => [{ op: "edges" }, ...(o.dark ? [{ op: "invert" }] : [])],
});
