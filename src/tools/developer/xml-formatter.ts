import type { ToolDef } from "../../core/types";
import { formatXml } from "../_lib/markup";
import { indentString } from "../_lib/prettier";

type Opt = { indent: "2" | "4" | "tab" };

const def: ToolDef<string, string, Opt> = {
  id: "xml-formatter",
  name: "XML Formatter",
  category: "Developer",
  template: "text",
  keywords: ["xml", "format", "pretty print", "beautify", "indent", "svg", "rss", "pom"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Indents XML one element per line. Text, CDATA and mixed content are kept as written.",
  options: {
    defaults: { indent: "2" },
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
    ],
  },
  async run(text, o) {
    return text.trim() ? formatXml(text, indentString(o.indent)) : "";
  },
  examples: [
    {
      name: "one line to tree",
      input: '<?xml version="1.0"?><note id="1"><to>Ana</to><body><![CDATA[a < b]]></body><empty/></note>',
      expect:
        '<?xml version="1.0"?>\n<note id="1">\n  <to>Ana</to>\n  <body><![CDATA[a < b]]></body>\n  <empty/>\n</note>',
    },
    {
      name: "edge: mixed content kept",
      input: "<p>Hello <b>you</b> there</p>",
      expect: "<p>Hello <b>you</b> there</p>",
    },
    { name: "invalid: tags cross", input: "<a><b></a></b>", error: "doesn't match <b>" },
  ],
};
export default def;
