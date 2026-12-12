import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { randomIndex, shuffle } from "../_lib/random";

type Opt = { items: string; n: number; repeat: boolean };

/** "Pizza*3" counts three times as likely; plain lines count once. */
export function weighted(text: string) {
  return String(text ?? "")
    .split(/\n|,/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = /^(.*?)\s*\*\s*(\d+)$/.exec(s);
      const w = m ? +m[2]! : 1;
      if (w < 1 || w > 1000) throw new ToolError(`Weights run from 1 to 1,000 ("${s.slice(0, 30)}").`);
      return { name: m ? m[1]! : s, w };
    });
}

// Secure random; with weights, an item's chance is its weight ÷ the total. Without repeats, a picked item leaves the draw.
const def: ToolDef<null, string, Opt> = {
  id: "random-picker",
  name: "Random Picker",
  category: "Utilities",
  template: "generator",
  keywords: ["random picker", "pick randomly", "random choice", "decide for me", "spin the wheel", "raffle draw"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Pick one or more items at random from your list: a winner, who goes first, what to eat. Give an item more chances with *3. Tap Again to draw again.",
  options: {
    defaults: { items: "Pizza\nBiryani\nDosa\nNoodles\nSalad", n: 1, repeat: false },
    fields: [
      { key: "items", label: "Items, one a line (add *3 for three chances)", type: "text", multiline: true },
      { key: "n", label: "How many to pick", type: "number", min: 1, max: 1000, step: 1 },
      { key: "repeat", label: "An item can be picked again", type: "toggle" },
    ],
  },
  async run(_, o) {
    const list = weighted(o.items);
    if (list.length < 2) throw new ToolError("Add at least two items.");
    if (list.length > 5000) throw new ToolError("Up to 5,000 items.");
    const n = num(o.n, "How many", 1, 1000);
    if (o.repeat !== true && n > list.length) throw new ToolError(`There are only ${list.length} items to pick from.`);
    const pool = shuffle([...list]);
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      const total = pool.reduce((a, x) => a + x.w, 0);
      let r = randomIndex(total);
      const j = pool.findIndex((x) => (r -= x.w) < 0);
      out.push(pool[j]!.name);
      if (o.repeat !== true) pool.splice(j, 1);
    }
    return n === 1 ? out[0]! : out.map((x, i) => `${i + 1}. ${x}`).join("\n");
  },
  examples: [
    { name: "one dish", input: null, expect: (s) => ["Pizza", "Biryani", "Dosa", "Noodles", "Salad"].includes(s) },
    {
      name: "draw all without repeats",
      input: null,
      opts: { n: 5 },
      expect: (s) =>
        s
          .split("\n")
          .map((l) => l.replace(/^\d+\. /, ""))
          .sort()
          .join() === "Biryani,Dosa,Noodles,Pizza,Salad",
    },
    { name: "edge: weights", input: null, opts: { items: "A*1000\nB", n: 1 }, expect: (s) => s === "A" || s === "B" },
    { name: "invalid: one item", input: null, opts: { items: "Only me" }, error: "two items" },
  ],
};
export default def;
