import type { ToolDef } from "../../core/types";
import { seeded } from "../_lib/graphic";
import { randomIndex } from "../_lib/random";
import { readTable, writeCsv } from "../_lib/table";

type Opt = { mode: "shuffle" | "sample" | "every" | "first" | "last"; n: number; seed: number };

const def: ToolDef<string, string, Opt> = {
  id: "sample-and-shuffle-rows",
  name: "Sample & Shuffle Rows",
  category: "Data",
  template: "text",
  keywords: ["shuffle csv rows", "random sample csv", "random rows", "every nth row", "subset csv", "randomize order"],
  io: { in: "csv", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Shuffle the rows of a table, pick a random sample of them, take every nth row, or the first or last few. The header stays on top. Give a seed to get the same shuffle again.",
  options: {
    defaults: { mode: "sample", n: 10, seed: 0 },
    fields: [
      {
        key: "mode",
        label: "Do",
        type: "segmented",
        choices: [
          ["shuffle", "Shuffle"],
          ["sample", "Random sample"],
          ["every", "Every nth"],
          ["first", "First"],
          ["last", "Last"],
        ],
      },
      { key: "n", label: "How many (or n)", type: "number", min: 1, max: 1_000_000, when: (o) => o.mode !== "shuffle" },
      {
        key: "seed",
        label: "Seed (0 for a new one each time)",
        type: "number",
        min: 0,
        max: 2 ** 31,
        when: (o) => o.mode === "shuffle" || o.mode === "sample",
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const { head, rows } = readTable(text);
    const n = Math.max(1, Math.min(1_000_000, Math.round(Number(o.n)) || 1));
    const rnd = Number(o.seed) > 0 ? seeded(Number(o.seed)) : null;
    const pick = (k: number) => (rnd ? Math.floor(rnd() * k) : randomIndex(k));
    const shuffled = () => {
      const a = [...rows];
      for (let i = a.length - 1; i > 0; i--) {
        const j = pick(i + 1);
        [a[i], a[j]] = [a[j]!, a[i]!];
      }
      return a;
    };
    let out: string[][];
    if (o.mode === "shuffle") out = shuffled();
    else if (o.mode === "every") out = rows.filter((_, i) => i % n === 0);
    else if (o.mode === "first") out = rows.slice(0, n);
    else if (o.mode === "last") out = rows.slice(-n);
    else {
      // A sample keeps the rows in their first order.
      const keep = new Set(shuffled().slice(0, n));
      out = rows.filter((r) => keep.has(r));
    }
    return writeCsv([head, ...out]);
  },
  examples: [
    {
      name: "a sample of 2 keeps order",
      input: "n\n1\n2\n3\n4\n5",
      opts: { n: 2 },
      expect: (o) => {
        const v = o.split("\n").slice(1).map(Number);
        return o.startsWith("n\n") && v.length === 2 && v[0]! < v[1]!;
      },
    },
    {
      name: "edge: the same seed shuffles the same way",
      input: "n\n1\n2\n3\n4\n5\n6",
      opts: { mode: "shuffle", seed: 7 },
      expect: "n\n5\n2\n3\n4\n6\n1",
    },
    { name: "edge: every 2nd", input: "n\na\nb\nc\nd", opts: { mode: "every", n: 2 }, expect: "n\na\nc" },
  ],
};
export default def;
