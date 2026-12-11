import type { ToolDef } from "../../core/types";
import { prettify } from "../_lib/prettier";

type Opt = { wrap: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "markdown-formatter",
  name: "Markdown Formatter",
  category: "Text & writing",
  template: "text",
  keywords: ["markdown", "md", "format", "tidy", "readme", "lint", "prettier", "tables"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Tidies Markdown: even lists, aligned tables, consistent headings and spacing.",
  options: {
    defaults: { wrap: false },
    fields: [{ key: "wrap", label: "Wrap long lines at 80", type: "toggle" }],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    return (
      await prettify(text, "markdown", { parser: "markdown", proseWrap: o.wrap === true ? "always" : "preserve" })
    ).trimEnd();
  },
  examples: [
    {
      name: "a messy table and list",
      input: "Title\n===\n* one\n+ two\n\n|a|b|\n|-|-|\n|long cell|x|",
      expect: "Title\n===\n\n- one\n\n* two\n\n| a         | b   |\n| --------- | --- |\n| long cell | x   |",
    },
    {
      name: "edge: wrapping",
      input: "word ".repeat(30).trim(),
      opts: { wrap: true },
      expect: (o) => o.split("\n").every((l) => l.length <= 80),
    },
    { name: "edge: empty", input: "", expect: "" },
  ],
};
export default def;
