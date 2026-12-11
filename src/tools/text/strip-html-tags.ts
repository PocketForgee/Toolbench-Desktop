import type { ToolDef } from "../../core/types";
import { stripTags } from "../_lib/markup";

type Opt = { lines: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "strip-html-tags",
  name: "Strip HTML Tags",
  category: "Text & writing",
  template: "text",
  keywords: ["html", "strip tags", "plain text", "remove tags", "clean", "extract text"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Plain text from HTML: tags, scripts and styles removed, &amp; and friends decoded.",
  options: {
    defaults: { lines: true },
    fields: [{ key: "lines", label: "Keep paragraphs on their own lines", type: "toggle" }],
  },
  async run(text, o) {
    return stripTags(text, o.lines !== false);
  },
  examples: [
    {
      name: "a snippet",
      input: "<h1>Title</h1><p>Tom &amp; <b>Jerry</b></p><script>x()</script><p>Bye</p>",
      expect: "Title\n\nTom & Jerry\n\nBye",
    },
    { name: "edge: one line", input: "<p>a</p><p>b<br>c</p>", opts: { lines: false }, expect: "a b c" },
    { name: "edge: no tags", input: "plain 3 < 4", expect: "plain 3 < 4" },
  ],
};
export default def;
