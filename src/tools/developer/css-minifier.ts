import type { ToolDef } from "../../core/types";
import { cssMinify } from "../_lib/minify";

const def: ToolDef<string, string> = {
  id: "css-minifier",
  name: "CSS Minifier",
  category: "Developer",
  template: "text",
  keywords: ["css", "minify", "compress", "stylesheet", "smaller", "strip comments"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Strips comments and spaces CSS doesn't need. /*! licence comments stay.",
  async run(text) {
    return cssMinify(text);
  },
  examples: [
    {
      name: "a rule",
      input: "/* nav */\na:hover ,\nb > i {\n  color : red ;\n  margin: 0  auto;\n}\n",
      expect: "a:hover,b > i{color:red;margin:0 auto}",
    },
    {
      name: "edge: strings, url() and calc keep their spaces",
      input: 'a { content: "x  y"; background: url(a;b.png); width: calc(100% - 2px) }',
      expect: 'a{content:"x  y";background:url(a;b.png);width:calc(100% - 2px)}',
    },
    {
      name: "edge: descendant pseudo-class keeps its space",
      input: "div :first-child { x: 1 }",
      expect: "div :first-child{x:1}",
    },
    { name: "edge: licence comment kept", input: "/*! MIT */ a { b: c; }", expect: "/*! MIT */ a{b:c}" },
  ],
};
export default def;
