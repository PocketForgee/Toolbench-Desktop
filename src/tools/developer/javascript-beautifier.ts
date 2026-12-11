import type { ToolDef } from "../../core/types";
import { indentOpts, prettify } from "../_lib/prettier";

type Opt = { indent: "2" | "4" | "tab"; semi: boolean; single: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "javascript-beautifier",
  name: "JavaScript Beautifier",
  category: "Developer",
  template: "text",
  keywords: ["javascript", "js", "beautify", "format", "pretty print", "unminify", "jsx", "prettier"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Makes minified or messy JavaScript (and JSX) readable, the way Prettier does.",
  options: {
    defaults: { indent: "2", semi: true, single: false },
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
      { key: "semi", label: "Semicolons", type: "toggle" },
      { key: "single", label: "Single quotes", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const out = await prettify(text, "babel", {
      parser: "babel",
      semi: o.semi !== false,
      singleQuote: o.single === true,
      ...indentOpts(o.indent),
    });
    return out.trimEnd();
  },
  examples: [
    {
      name: "minified",
      input: 'function f(a,b){if(a){return b}return"x"}',
      expect: 'function f(a, b) {\n  if (a) {\n    return b;\n  }\n  return "x";\n}',
    },
    {
      name: "edge: JSX, no semicolons, single quotes",
      input: 'const a=<b c="d">{e}</b>',
      opts: { semi: false, single: true },
      expect: 'const a = <b c="d">{e}</b>',
    },
    { name: "invalid: syntax error", input: "let = ;", error: "Line 1" },
  ],
};
export default def;
