import type { ToolDef } from "../../core/types";
import { lineOp } from "../_lib/lines";
import { int } from "../_lib/random";

type Opt = { start: number; sep: ". " | ") " | ": " | "\t" | " "; pad: boolean; skipEmpty: boolean; remove: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "line-numbers",
  name: "Line Numbers",
  category: "Text & writing",
  template: "text",
  keywords: ["line numbers", "number lines", "numbered list", "add numbers", "remove line numbers"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about: "Numbers each line (1. 2. 3.), or takes the numbers off a numbered list or copied code.",
  options: {
    defaults: { start: 1, sep: ". ", pad: false, skipEmpty: false, remove: false },
    fields: [
      { key: "remove", label: "Remove numbers instead", type: "toggle" },
      { key: "start", label: "Start at", type: "number", min: 0, max: 1000000 },
      {
        key: "sep",
        label: "After the number",
        type: "segmented",
        choices: [
          [". ", "1."],
          [") ", "1)"],
          [": ", "1:"],
          ["\t", "Tab"],
          [" ", "Space"],
        ],
      },
      { key: "pad", label: "Line up numbers (01, 02 … 10)", type: "toggle" },
      { key: "skipEmpty", label: "Don't number empty lines", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (o.remove === true)
      return lineOp(text, (lines) => {
        const bare = lines.map((l) => l.replace(/^\s*\d+(?:[.):|\]-] ?)?/, ""));
        // Drop the gutter, not the code's own indentation: remove only the spaces every line shares.
        const gutter = Math.min(...bare.filter((l) => l.trim()).map((l) => /^[ \t]*/.exec(l)![0].length));
        return bare.map((l) => l.slice(Number.isFinite(gutter) ? gutter : 0));
      });
    const start = int(o.start, 0, 1_000_000, 1);
    const sep = [". ", ") ", ": ", "\t", " "].includes(o.sep) ? o.sep : ". ";
    return lineOp(text, (lines) => {
      const total = o.skipEmpty === true ? lines.filter((l) => l.trim()).length : lines.length;
      const width = String(start + total - 1).length;
      let n = start;
      return lines.map((l) => {
        if (o.skipEmpty === true && !l.trim()) return l;
        const num = String(n++);
        return (o.pad === true ? num.padStart(width, "0") : num) + sep + l;
      });
    });
  },
  examples: [
    { name: "number lines", input: "milk\neggs\nbread\n", expect: "1. milk\n2. eggs\n3. bread\n" },
    {
      name: "edge: pad from 9, skip blanks",
      input: "a\n\nb\nc",
      opts: { start: 9, pad: true, skipEmpty: true, sep: ") " },
      expect: "09) a\n\n10) b\n11) c",
    },
    {
      name: "edge: remove numbers from code",
      input: "1  def f():\n2      return 1\n3  done",
      opts: { remove: true },
      expect: "def f():\n    return 1\ndone",
    },
    {
      name: "edge: remove from a list",
      input: "1. milk\n2) eggs\n10. bread",
      opts: { remove: true },
      expect: "milk\neggs\nbread",
    },
  ],
};
export default def;
