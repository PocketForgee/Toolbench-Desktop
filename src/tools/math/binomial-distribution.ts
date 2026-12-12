import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { lchoose, sig } from "../_lib/stats";

type Opt = { n: number; p: number; k: number };

/** P(X = k) for X ~ Binomial(n, p), in logs so large n doesn't overflow. */
export function pmf(n: number, p: number, k: number) {
  if (p === 0) return k === 0 ? 1 : 0;
  if (p === 1) return k === n ? 1 : 0;
  return Math.exp(lchoose(n, k) + k * Math.log(p) + (n - k) * Math.log(1 - p));
}

// Checks (scipy): n 10, p 0.5, k 3 → P(X = 3) 0.1171875, P(X ≤ 3) 0.171875, P(X ≥ 3) 0.9453125.
const def = calc<Opt>({
  id: "binomial-distribution",
  name: "Binomial Distribution",
  category: "Math",
  keywords: [
    "binomial distribution",
    "binomial probability",
    "n trials",
    "success probability",
    "binomial calculator",
    "coin flip probability",
  ],
  about:
    "The chance of exactly k successes in n independent tries with success chance p, and of at most, at least, fewer or more than k, with the mean, spread and the whole table.",
  options: {
    defaults: { n: 10, p: 0.5, k: 3 },
    fields: [
      { key: "n", label: "Trials n", type: "number", min: 1, max: 100000, step: 1 },
      { key: "p", label: "Chance of success p", type: "number", min: 0, max: 1, step: 0.01 },
      { key: "k", label: "Successes k", type: "number", min: 0, max: 100000, step: 1 },
    ],
  },
  async run(_, o) {
    const n = num(o.n, "Trials", 1, 100000);
    const p = num(o.p, "Chance of success", 0, 1);
    const k = num(o.k, "Successes", 0, 100000);
    if (!Number.isInteger(n) || !Number.isInteger(k))
      throw new ToolError("Trials and successes must be whole numbers.");
    if (k > n) throw new ToolError("Successes can't be more than trials.");
    const all = Array.from({ length: n + 1 }, (_, i) => pmf(n, p, i));
    const le = all.slice(0, k + 1).reduce((a, b) => a + b, 0);
    const ge = all.slice(k).reduce((a, b) => a + b, 0);
    const f = (x: number) => sig(Math.min(1, Math.max(0, x)), 7);
    let cum = 0;
    return {
      primary: { label: `P(X = ${k})`, value: f(all[k]!) },
      rows: [
        [`P(X ≤ ${k})`, f(le)],
        [`P(X ≥ ${k})`, f(ge)],
        [`P(X < ${k})`, f(le - all[k]!)],
        [`P(X > ${k})`, f(ge - all[k]!)],
        ["Mean np", sig(n * p, 7)],
        ["Standard deviation", sig(Math.sqrt(n * p * (1 - p)), 7)],
      ],
      table:
        n <= 60
          ? {
              caption: "Distribution",
              head: ["k", "P(X = k)", "P(X ≤ k)"],
              rows: all.map((v, i) => [String(i), f(v), f((cum += v))]),
            }
          : undefined,
    };
  },
  examples: [
    {
      name: "ten coin flips",
      input: null,
      expect: (o) =>
        o.primary.value === "0.1171875" &&
        row(o, "P(X ≤ 3)") === "0.171875" &&
        row(o, "P(X ≥ 3)") === "0.9453125" &&
        o.table!.rows.length === 11,
    },
    {
      name: "rare event",
      input: null,
      opts: { n: 100, p: 0.01, k: 0 },
      expect: (o) => o.primary.value === "0.3660323" && o.table === undefined,
    },
    { name: "edge: p of 1", input: null, opts: { p: 1, k: 10 }, expect: (o) => o.primary.value === "1" },
    { name: "invalid: k above n", input: null, opts: { k: 11 }, error: "can't be more" },
  ],
});
export default def;
