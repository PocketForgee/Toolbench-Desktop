import type { ToolDef } from "../../core/types";
import { lineOp } from "../_lib/lines";

type Opt = { by: "alpha" | "natural" | "number" | "length"; reverse: boolean; ignoreCase: boolean; unique: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "sort-lines",
  name: "Sort Lines",
  category: "Text & writing",
  template: "text",
  keywords: ["sort lines", "alphabetical order", "sort list", "a to z", "natural sort", "order"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Sorts lines A to Z, naturally (file2 before file10), by number or by length. Accents sort where readers expect.",
  options: {
    defaults: { by: "natural", reverse: false, ignoreCase: true, unique: false },
    fields: [
      {
        key: "by",
        label: "Sort",
        type: "segmented",
        choices: [
          ["natural", "Natural"],
          ["alpha", "A–Z"],
          ["number", "Number"],
          ["length", "Length"],
        ],
      },
      { key: "reverse", label: "Reverse order", type: "toggle" },
      { key: "ignoreCase", label: "Ignore capitals", type: "toggle" },
      { key: "unique", label: "Drop repeats", type: "toggle" },
    ],
  },
  async run(text, o) {
    const coll = new Intl.Collator(undefined, {
      numeric: o.by === "natural",
      sensitivity: o.ignoreCase === false ? "variant" : "accent",
    });
    // Lines without a number sort after those with one.
    const num = (s: string) => {
      const m = /-?\d+(?:[.,]\d+)?/.exec(s.replace(/[\s,](?=\d{3}\b)/g, ""));
      return m ? Number(m[0].replace(",", ".")) : Infinity;
    };
    const cmp =
      o.by === "number"
        ? (a: string, b: string) => num(a) - num(b) || coll.compare(a, b)
        : o.by === "length"
          ? (a: string, b: string) => [...a].length - [...b].length || coll.compare(a, b)
          : coll.compare;
    return lineOp(text, (lines) => {
      let out = [...lines].sort((a, b) => {
        const c = cmp(a, b);
        return Number.isNaN(c) ? 0 : c;
      });
      if (o.unique === true) out = out.filter((l, i) => i === 0 || coll.compare(l, out[i - 1]!) !== 0);
      return o.reverse === true ? out.reverse() : out;
    });
  },
  examples: [
    { name: "natural order", input: "file10\nfile2\nFile1\n", expect: "File1\nfile2\nfile10\n" },
    {
      name: "edge: accents sort with their letter",
      input: "zebra\nÉclair\nedge\napple",
      opts: { by: "alpha" },
      expect: "apple\nÉclair\nedge\nzebra",
    },
    {
      name: "edge: by number, reversed",
      input: "item 3\nitem 1,200\nno number\nitem -5",
      opts: { by: "number", reverse: true },
      expect: "no number\nitem 1,200\nitem 3\nitem -5",
    },
    {
      name: "edge: by length, drop repeats",
      input: "ccc\na\nbb\na",
      opts: { by: "length", unique: true },
      expect: "a\nbb\nccc",
    },
  ],
};
export default def;
