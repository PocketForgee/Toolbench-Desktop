import { ToolError, type ToolDef } from "../../core/types";
import { syntaxError } from "../_lib/prettier";

type Opt = { mangle: boolean; module: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "javascript-minifier",
  name: "JavaScript Minifier",
  category: "Developer",
  template: "text",
  keywords: ["javascript", "js", "minify", "uglify", "terser", "compress", "smaller"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Shrinks JavaScript with Terser: drops spaces and dead code, shortens local names.",
  options: {
    defaults: { mangle: true, module: false },
    fields: [
      { key: "mangle", label: "Shorten local names", type: "toggle" },
      { key: "module", label: "ES module", type: "toggle", hint: "Allows import/export and top-level renaming" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { minify } = await import("terser");
    try {
      const r = await minify(text, {
        mangle: o.mangle !== false,
        module: o.module === true,
        format: { comments: /^!|@license|@preserve/ },
      });
      return r.code ?? "";
    } catch (e) {
      if (e instanceof Error || (e && typeof e === "object" && "message" in e)) throw syntaxError(e);
      throw new ToolError("This JavaScript can't be minified.");
    }
  },
  examples: [
    {
      name: "a function",
      input: "function add(first, second) {\n  // sum\n  return first + second;\n}\nconsole.log(add(1, 2));",
      expect: "function add(d,n){return d+n}console.log(add(1,2));",
    },
    { name: "edge: dead code dropped", input: "if (false) { a(); } b();", opts: { mangle: false }, expect: "b();" },
    {
      name: "edge: licence kept",
      input: "/*! MIT */ let x = 1; console.log(x)",
      opts: { module: true },
      expect: "/*! MIT */console.log(1);",
    },
    { name: "invalid: syntax error", input: "let = ;", error: "Line 1" },
  ],
};
export default def;
