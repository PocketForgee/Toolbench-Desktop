import type { ToolDef } from "../../core/types";
import { compile, RX_DEFAULTS, RX_FIELDS, type RxOpts } from "../_lib/rx";

type Opt = RxOpts & { empty: boolean; trim: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "regex-splitter",
  name: "Regex Splitter",
  category: "Developer",
  template: "text",
  keywords: ["regex", "split", "delimiter", "separate", "tokenize", "explode", "regexp"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  worker: true,
  about: "Splits text wherever a pattern matches and puts each piece on its own line.",
  options: {
    defaults: { ...RX_DEFAULTS, pattern: "[,;]\\s*", empty: false, trim: true },
    fields: [
      ...RX_FIELDS,
      { key: "trim", label: "Trim each piece", type: "toggle" },
      { key: "empty", label: "Keep empty pieces", type: "toggle" },
    ],
  },
  async run(text, o) {
    const re = compile(o);
    if (!re || !text) return "";
    // Unmatched optional groups split in as undefined.
    let parts = text.split(re).map((p) => p ?? "");
    if (o.trim !== false) parts = parts.map((p) => p.trim());
    if (o.empty !== true) parts = parts.filter((p) => p !== "");
    return parts.join("\n");
  },
  examples: [
    { name: "commas and semicolons", input: "red, green;blue ,  ", expect: "red\ngreen\nblue" },
    {
      name: "edge: captured separators kept",
      input: "a1b22c",
      opts: { pattern: "(\\d+)", empty: true },
      expect: "a\n1\nb\n22\nc",
    },
    { name: "invalid: bad pattern", input: "abc", opts: { pattern: "[" }, error: "Not a valid pattern" },
  ],
};
export default def;
