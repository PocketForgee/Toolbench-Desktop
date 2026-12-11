import type { Stat, ToolDef } from "../../core/types";
import { parseXml } from "../_lib/markup";

const def: ToolDef<string, Stat[]> = {
  id: "xml-validator",
  name: "XML Validator",
  category: "Developer",
  template: "text",
  keywords: ["xml", "validate", "well-formed", "check", "lint", "syntax"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about: "Checks that XML is well-formed and points to the line and column of the first problem.",
  async run(text) {
    if (!text.trim()) return [];
    const { info } = parseXml(text);
    return [
      { label: "Well-formed", value: "Yes" },
      { label: "Root element", value: `<${info.root}>` },
      { label: "Elements", value: info.elements.toLocaleString("en-US") },
      { label: "Attributes", value: info.attributes.toLocaleString("en-US") },
      { label: "Deepest nesting", value: String(info.depth) },
      { label: "Comments", value: String(info.comments) },
    ];
  },
  examples: [
    {
      name: "a valid feed",
      input: '<rss version="2.0"><channel><title>A &amp; B</title><item/><!-- x --></channel></rss>',
      expect: [
        { label: "Well-formed", value: "Yes" },
        { label: "Root element", value: "<rss>" },
        { label: "Elements", value: "4" },
        { label: "Attributes", value: "1" },
        { label: "Deepest nesting", value: "3" },
        { label: "Comments", value: "1" },
      ],
    },
    { name: "invalid: HTML entity", input: "<a>&nbsp;</a>", error: "Line 1, column 4: &nbsp; isn't defined" },
    { name: "invalid: two roots", input: "<a/><b/>", error: "one root element" },
    {
      name: "invalid: unclosed",
      input: "<a>\n  <b>\n</a>",
      error: "Line 3, column 1: </a> doesn't match <b> from line 2",
    },
  ],
};
export default def;
