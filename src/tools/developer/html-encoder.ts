import type { ToolDef } from "../../core/types";
import { htmlEncode } from "../_lib/codec";

type Opt = { all: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "html-encoder",
  name: "HTML Encoder",
  category: "Developer",
  template: "text",
  keywords: ["html", "encode", "entities", "escape", "xss", "ampersand", "lt gt"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Escapes & < > \" ' so text shows as text in HTML.",
  options: {
    defaults: { all: false },
    fields: [{ key: "all", label: "Also non-ASCII", type: "toggle", hint: "é becomes &#233;" }],
  },
  async run(text, o) {
    return htmlEncode(text, o.all === true);
  },
  examples: [
    {
      name: "a tag",
      input: `<a href="x">Tom & Jerry's</a>`,
      expect: "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;",
    },
    { name: "edge: non-ASCII as numbers", input: "café 😀", opts: { all: true }, expect: "caf&#233; &#128512;" },
    { name: "edge: empty", input: "", expect: "" },
  ],
};
export default def;
