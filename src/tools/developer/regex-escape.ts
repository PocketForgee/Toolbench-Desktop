import type { ToolDef } from "../../core/types";

type Opt = { slash: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "regex-escape",
  name: "Regex Escape",
  category: "Developer",
  template: "text",
  keywords: ["regex", "escape", "regular expression", "literal", "special characters", "RegExp"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Escapes . * + ? ^ $ { } ( ) | [ ] \\ so text matches literally in a regex.",
  options: {
    defaults: { slash: false },
    fields: [{ key: "slash", label: "Also escape /", type: "toggle", hint: "For /…/ literals in JavaScript" }],
  },
  async run(text, o) {
    const s = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return o.slash === true ? s.replace(/\//g, "\\/") : s;
  },
  examples: [
    { name: "a price", input: "$5.00 (approx.)", expect: "\\$5\\.00 \\(approx\\.\\)" },
    { name: "edge: slashes", input: "a/b", opts: { slash: true }, expect: "a\\/b" },
    { name: "edge: plain text unchanged", input: "hello world", expect: "hello world" },
  ],
};
export default def;
