import type { Stat, ToolDef } from "../../core/types";
import { convert, type Case } from "../_lib/case";

const ROWS: [Case, string][] = [
  ["sentence", "Sentence case"],
  ["title", "Title Case"],
  ["lower", "lowercase"],
  ["upper", "UPPERCASE"],
  ["camel", "camelCase"],
  ["pascal", "PascalCase"],
  ["snake", "snake_case"],
  ["kebab", "kebab-case"],
  ["constant", "CONSTANT_CASE"],
  ["dot", "dot.case"],
  ["path", "path/case"],
];

const def: ToolDef<string, Stat[]> = {
  id: "case-converter",
  name: "Case Converter",
  category: "Text & writing",
  template: "converter",
  keywords: ["case converter", "change case", "upper lower", "title case", "camelcase", "snake case", "capitalize"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Your text in every case at once: sentence, title, upper, lower and the programming cases. Tap one to copy it.",
  async run(text) {
    if (!text.trim()) return [];
    // Long text only gets the prose cases; identifier cases of a whole essay help no one.
    const rows = text.length > 2000 ? ROWS.slice(0, 4) : ROWS;
    return rows.map(([c, label]) => ({ label, value: convert(text, c) }));
  },
  examples: [
    {
      name: "a phrase",
      input: "the quick brown fox",
      expect: (o) =>
        o.map((r) => r.value).join("|") ===
        "The quick brown fox|The Quick Brown Fox|the quick brown fox|THE QUICK BROWN FOX|theQuickBrownFox|TheQuickBrownFox|the_quick_brown_fox|the-quick-brown-fox|THE_QUICK_BROWN_FOX|the.quick.brown.fox|the/quick/brown/fox",
    },
    {
      name: "edge: from an identifier",
      input: "userAccountID",
      expect: (o) => o[6]!.value === "user_account_id" && o[1]!.value === "userAccountID",
    },
    { name: "edge: long text gets prose cases only", input: "word ".repeat(500), expect: (o) => o.length === 4 },
  ],
};
export default def;
