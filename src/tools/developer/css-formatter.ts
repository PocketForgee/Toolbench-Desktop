import type { ToolDef } from "../../core/types";
import { indentOpts, prettify } from "../_lib/prettier";

type Opt = { lang: "css" | "scss" | "less"; indent: "2" | "4" | "tab" };

const def: ToolDef<string, string, Opt> = {
  id: "css-formatter",
  name: "CSS Formatter",
  category: "Developer",
  template: "text",
  keywords: ["css", "format", "beautify", "pretty print", "scss", "less", "stylesheet", "prettier"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Lays out CSS, SCSS or Less one declaration per line.",
  options: {
    defaults: { lang: "css", indent: "2" },
    fields: [
      {
        key: "lang",
        label: "Language",
        type: "segmented",
        choices: [
          ["css", "CSS"],
          ["scss", "SCSS"],
          ["less", "Less"],
        ],
      },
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
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const parser = o.lang === "scss" || o.lang === "less" ? o.lang : "css";
    return (await prettify(text, "css", { parser, ...indentOpts(o.indent) })).trimEnd();
  },
  examples: [
    {
      name: "minified to readable",
      input: "a{color:red;margin:0 auto}b,i{font-weight:700}",
      expect: "a {\n  color: red;\n  margin: 0 auto;\n}\nb,\ni {\n  font-weight: 700;\n}",
    },
    {
      name: "edge: SCSS nesting",
      input: ".a{.b{c:d}}",
      opts: { lang: "scss" },
      expect: ".a {\n  .b {\n    c: d;\n  }\n}",
    },
    { name: "invalid: unclosed block", input: "a { color: red", error: "Line 1" },
  ],
};
export default def;
