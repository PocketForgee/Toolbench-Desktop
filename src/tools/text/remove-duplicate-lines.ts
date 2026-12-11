import type { ToolDef } from "../../core/types";
import { lineOp } from "../_lib/lines";

type Opt = { ignoreCase: boolean; trim: boolean; keepEmpty: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "remove-duplicate-lines",
  name: "Remove Duplicate Lines",
  category: "Text & writing",
  template: "text",
  keywords: ["remove duplicates", "dedupe", "unique lines", "duplicate lines", "distinct"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Keeps the first of each repeated line, in the original order.",
  options: {
    defaults: { ignoreCase: false, trim: true, keepEmpty: false },
    fields: [
      { key: "ignoreCase", label: "Ignore capitals", type: "toggle", hint: "Apple and apple count as the same" },
      { key: "trim", label: "Ignore spaces at the ends", type: "toggle" },
      { key: "keepEmpty", label: "Keep empty lines", type: "toggle" },
    ],
  },
  async run(text, o) {
    return lineOp(text, (lines) => {
      const seen = new Set<string>();
      return lines.filter((l) => {
        if (!l.trim()) return o.keepEmpty === true;
        let k = o.trim === false ? l : l.trim();
        if (o.ignoreCase === true) k = k.toLocaleLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
    });
  },
  examples: [
    { name: "repeats removed", input: "apple\nbanana\napple\ncherry\nbanana\n", expect: "apple\nbanana\ncherry\n" },
    {
      name: "edge: ignore capitals and ends",
      input: "Apple\r\n apple \r\nAPPLE\r\npear",
      opts: { ignoreCase: true },
      expect: "Apple\r\npear",
    },
    { name: "edge: keep empty lines", input: "a\n\na\n\nb", opts: { keepEmpty: true }, expect: "a\n\n\nb" },
  ],
};
export default def;
