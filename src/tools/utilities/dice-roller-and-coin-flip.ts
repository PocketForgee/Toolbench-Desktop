import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { randomIndex } from "../_lib/random";

type Opt = { mode: string; dice: string; times: number; coins: number };

/** "2d6+3", "d20", "4d6kh3" (keep highest 3), "2d20kl1", "1d100-5": each die from the secure random source. */
export function roll(expr: string, die: (sides: number) => number = (s) => 1 + randomIndex(s)) {
  const src = expr.replace(/\s+/g, "").toLowerCase();
  if (!/^[+-]?(\d*d(\d+|%)(k[hl]\d+)?|\d+)([+-](\d*d(\d+|%)(k[hl]\d+)?|\d+))*$/.test(src))
    throw new ToolError(`Write dice like 2d6+3, d20 or 4d6kh3 ("${expr.slice(0, 20)}").`);
  let total = 0;
  const parts: string[] = [];
  let dice = 0;
  for (const m of src.matchAll(/([+-]?)(?:(\d*)d(\d+|%)(?:k([hl])(\d+))?|(\d+))/g)) {
    const sign = m[1] === "-" ? -1 : 1;
    if (m[6] !== undefined) {
      total += sign * +m[6];
      parts.push(`${sign < 0 ? "−" : "+"} ${m[6]}`);
      continue;
    }
    const n = m[2] ? +m[2] : 1;
    const sides = m[3] === "%" ? 100 : +m[3]!;
    dice += n;
    if (n < 1 || n > 1000 || dice > 1000) throw new ToolError("Up to 1,000 dice at once.");
    if (sides < 2 || sides > 1000) throw new ToolError("Dice have 2 to 1,000 sides.");
    const rolls = Array.from({ length: n }, () => die(sides));
    let kept = rolls;
    if (m[4]) {
      const k = +m[5]!;
      if (k < 1 || k > n) throw new ToolError(`Keep between 1 and ${n} dice.`);
      kept = [...rolls].sort((a, b) => (m[4] === "h" ? b - a : a - b)).slice(0, k);
    }
    const sum = kept.reduce((a, x) => a + x, 0);
    total += sign * sum;
    parts.push(
      `${sign < 0 ? "−" : "+"} ${n}d${sides}${m[4] ? `k${m[4]}${m[5]}` : ""} [${rolls.join(", ")}]${m[4] ? ` keep ${kept.join(", ")}` : ""}`,
    );
  }
  return { total, text: parts.join(" ").replace(/^\+ /, "").replace(/^− /, "−") };
}

// Each die is a uniform draw (rejection sampling, no modulo bias). Coins: heads and tails with a tally.
const def: ToolDef<null, string, Opt> = {
  id: "dice-roller-and-coin-flip",
  name: "Dice Roller & Coin Flip",
  category: "Utilities",
  template: "generator",
  keywords: ["dice roller", "roll dice", "coin flip", "heads or tails", "d20 roller", "rpg dice"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Roll any dice (2d6+3, d20, 4d6 keep highest 3) or flip coins, with every roll shown. Tap Again to roll again.",
  options: {
    defaults: { mode: "dice", dice: "2d6", times: 1, coins: 1 },
    fields: [
      {
        key: "mode",
        label: "Roll",
        type: "segmented",
        choices: [
          ["dice", "Dice"],
          ["coin", "Coins"],
        ],
      },
      { key: "dice", label: "Dice", type: "text", placeholder: "2d6+3, d20, 4d6kh3", when: (o) => o.mode !== "coin" },
      { key: "times", label: "Times", type: "number", min: 1, max: 100, step: 1, when: (o) => o.mode !== "coin" },
      { key: "coins", label: "Coins", type: "number", min: 1, max: 1000, step: 1, when: (o) => o.mode === "coin" },
    ],
  },
  async run(_, o) {
    if (o.mode === "coin") {
      const n = num(o.coins, "Coins", 1, 1000);
      const f = Array.from({ length: n }, () => (randomIndex(2) ? "Heads" : "Tails"));
      if (n === 1) return f[0]!;
      const h = f.filter((x) => x === "Heads").length;
      return `${f.map((x) => x[0]).join(" ")}\nHeads ${h}, Tails ${n - h}`;
    }
    const times = num(o.times, "Times", 1, 100);
    const rolls = Array.from({ length: times }, () => roll(String(o.dice ?? "")));
    if (times === 1) return `${rolls[0]!.total}\n${rolls[0]!.text}`;
    return (
      rolls.map((r, i) => `${i + 1}. ${r.total}  ${r.text}`).join("\n") +
      `\nTotal of all: ${rolls.reduce((a, r) => a + r.total, 0)}`
    );
  },
  examples: [
    { name: "2d6 totals 2 to 12", input: null, expect: (s) => +s.split("\n")[0]! >= 2 && +s.split("\n")[0]! <= 12 },
    {
      name: "fixed dice: 4d6 keep highest 3, plus 2",
      input: null,
      expect: () => {
        let i = 0;
        const r = roll("4d6kh3+2", () => [1, 5, 3, 6][i++]!);
        return r.total === 16 && r.text === "4d6kh3 [1, 5, 3, 6] keep 6, 5, 3 + 2";
      },
    },
    {
      name: "edge: ten coins tally",
      input: null,
      opts: { mode: "coin", coins: 10 },
      expect: (s) => /^([HT] ){9}[HT]\nHeads \d+, Tails \d+$/.test(s),
    },
    { name: "invalid: nonsense", input: null, opts: { dice: "two dice" }, error: "Write dice like" },
    { name: "invalid: d1", input: null, opts: { dice: "3d1" }, error: "2 to 1,000 sides" },
  ],
};
export default def;
