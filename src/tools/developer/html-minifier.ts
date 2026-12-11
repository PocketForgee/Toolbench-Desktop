import type { ToolDef } from "../../core/types";
import { htmlMinify } from "../_lib/markup";

type Opt = { comments: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "html-minifier",
  name: "HTML Minifier",
  category: "Developer",
  template: "text",
  keywords: ["html", "minify", "compress", "whitespace", "strip comments", "smaller"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Removes comments and whitespace that browsers ignore. pre, textarea and scripts stay as written.",
  options: {
    defaults: { comments: false },
    fields: [{ key: "comments", label: "Keep comments", type: "toggle" }],
  },
  async run(text, o) {
    return htmlMinify(text, o.comments === true);
  },
  examples: [
    {
      name: "a page",
      input:
        "<!DOCTYPE html>\n<html>\n  <head>\n    <title> Hi </title>\n  </head>\n  <body>\n    <!-- nav -->\n    <p>Hello   <b>big</b>   world</p>\n  </body>\n</html>",
      expect: "<!DOCTYPE html><html><head><title>Hi</title></head><body><p>Hello <b>big</b> world</p></body></html>",
    },
    {
      name: "edge: pre keeps its spaces",
      input: "<div>\n<pre>  a\n   b</pre>\n</div>",
      expect: "<div><pre>  a\n   b</pre></div>",
    },
    {
      name: "edge: inline CSS minified",
      input: "<style>\n a { color : red ; }\n</style>",
      expect: "<style>a{color:red}</style>",
    },
  ],
};
export default def;
