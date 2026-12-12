import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";
import { randomBetween, randomIndex } from "../_lib/random";

type Opt = { min: number; max: number; n: number; places: number; unique: boolean; sort: boolean };

// Uniform draws from the device's secure random source (crypto.getRandomValues); decimals are whole numbers of
// 10^-places, so every value in range is equally likely. No repeats uses a partial Fisher–Yates over the range.
const def: ToolDef<null, string, Opt> = {
  id: "random-number-generator",
  name: "Random Number Generator",
  category: "Utilities",
  template: "generator",
  keywords: [
    "random number generator",
    "rng",
    "pick a number",
    "random number between",
    "lottery numbers",
    "random integer",
  ],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Random numbers between any two values: whole or with decimals, one or many, with or without repeats, sorted if you like. Uses the device's secure random source.",
  options: {
    defaults: { min: 1, max: 100, n: 1, places: 0, unique: true, sort: false },
    fields: [
      { key: "min", label: "From", type: "number" },
      { key: "max", label: "To", type: "number" },
      { key: "n", label: "How many", type: "number", min: 1, max: 10000, step: 1 },
      { key: "places", label: "Decimal places", type: "number", min: 0, max: 6, step: 1 },
      { key: "unique", label: "No repeats", type: "toggle" },
      { key: "sort", label: "Sort", type: "toggle" },
    ],
  },
  async run(_, o) {
    const p = num(o.places, "Decimal places", 0, 6);
    const k = 10 ** Math.round(p);
    const lo = Math.ceil(num(o.min, "From", -1e12, 1e12) * k - 1e-9);
    const hi = Math.floor(num(o.max, "To", -1e12, 1e12) * k + 1e-9);
    if (hi < lo) throw new ToolError("“To” must be at least “From”.");
    if (hi - lo >= 2 ** 53) throw new ToolError("That range is too wide: use fewer decimal places or a smaller range.");
    const n = num(o.n, "How many", 1, 10000);
    const span = hi - lo + 1;
    let vals: number[];
    if (o.unique === true) {
      if (n > span) throw new ToolError(`Only ${span.toLocaleString("en-US")} different values fit in that range.`);
      const swapped = new Map<number, number>();
      vals = [];
      for (let i = 0; i < n; i++) {
        const j = i + (span - i <= 0x100000000 ? randomIndex(span - i) : randomBetween(0, span - i - 1));
        vals.push(swapped.get(j) ?? j);
        swapped.set(j, swapped.get(i) ?? i);
      }
      vals = vals.map((v) => v + lo);
    } else vals = Array.from({ length: n }, () => randomBetween(lo, hi));
    if (o.sort === true) vals.sort((a, b) => a - b);
    return vals.map((v) => (v / k).toFixed(Math.round(p)).replace("-", "−")).join(n > 20 ? "\n" : ", ");
  },
  examples: [
    { name: "one number from 1 to 100", input: null, expect: (s) => /^\d+$/.test(s) && +s >= 1 && +s <= 100 },
    {
      name: "a full shuffle of 1–10 has each once",
      input: null,
      opts: { max: 10, n: 10, sort: true },
      expect: "1, 2, 3, 4, 5, 6, 7, 8, 9, 10",
    },
    {
      name: "edge: decimals stay in range",
      input: null,
      opts: { min: 0, max: 1, n: 5, places: 2, unique: false },
      expect: (s) => s.split(", ").every((x) => /^[01]\.\d\d$/.test(x) && +x <= 1),
    },
    { name: "invalid: more unique numbers than fit", input: null, opts: { max: 5, n: 6 }, error: "Only 5 different" },
  ],
};
export default def;
