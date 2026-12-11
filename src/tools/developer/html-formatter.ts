import type { ToolDef } from "../../core/types";
import { indentOpts, prettify } from "../_lib/prettier";

type Opt = { indent: "2" | "4" | "tab"; width: "80" | "120" };

const def: ToolDef<string, string, Opt> = {
  id: "html-formatter",
  name: "HTML Formatter",
  category: "Developer",
  template: "text",
  keywords: ["html", "format", "beautify", "pretty print", "indent", "markup", "prettier"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Indents HTML, with its inline CSS and scripts, the way Prettier does.",
  options: {
    defaults: { indent: "2", width: "80" },
    fields: [
      {
        key: "indent",
        label: "Indent",
        type: "segmented",
        choices: [
          ["2", "2 spaces"],
          ["4", "4 spaces"],
          ["tab", "Tab"],
        ],
      },
      {
        key: "width",
        label: "Line length",
        type: "segmented",
        choices: [
          ["80", "80"],
          ["120", "120"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const out = await prettify(text, "html", {
      parser: "html",
      printWidth: o.width === "120" ? 120 : 80,
      ...indentOpts(o.indent),
    });
    return out.trimEnd();
  },
  examples: [
    {
      name: "a list",
      input: "<ul><li>One</li><li>Two</li></ul>",
      expect: "<ul>\n  <li>One</li>\n  <li>Two</li>\n</ul>",
    },
    {
      name: "edge: inline style and script formatted too",
      input: "<style>a{color:red}</style><script>let x=1</script>",
      expect: (o) => o.includes("a {\n    color: red;\n  }") && o.includes("let x = 1;"),
    },
    { name: "invalid: broken end tag", input: "<div></span>", error: "Line 1" },
  ],
};
export default def;
