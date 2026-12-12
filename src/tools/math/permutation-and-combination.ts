import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { n: number; r: number };

const fall = (n: bigint, r: bigint) => {
  let p = 1n;
  for (let i = 0n; i < r; i++) p *= n - i;
  return p;
};
const fact = (n: bigint) => fall(n, n);
const show = (x: bigint) => {
  const s = x.toString();
  return s.length <= 30
    ? Number(x) < 1e21
      ? BigInt(s).toLocaleString("en-US")
      : s
    : `${s[0]}.${s.slice(1, 10)} × 10^${s.length - 1} (${s.length} digits)`;
};

// Exact with BigInt. nPr = n!/(n − r)!, nCr = nPr/r!, with repetition n^r and C(n + r − 1, r).
// Check: n 10, r 3 → 720 arrangements, 120 selections, 1,000 with repeats, 220 multisets.
const def = calc<Opt>({
  id: "permutation-and-combination",
  name: "Permutation & Combination",
  category: "Math",
  keywords: [
    "permutation calculator",
    "combination calculator",
    "npr ncr",
    "n choose r",
    "arrangements",
    "how many ways",
  ],
  about:
    "How many ways to choose r things from n: ordered (permutations) and unordered (combinations), with and without repetition, exact to any size.",
  options: {
    defaults: { n: 10, r: 3 },
    fields: [
      { key: "n", label: "n (things to choose from)", type: "number", min: 0, max: 5000, step: 1 },
      { key: "r", label: "r (how many you pick)", type: "number", min: 0, max: 5000, step: 1 },
    ],
  },
  async run(_, o) {
    const ok = (v: unknown) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 5000;
    if (!ok(o.n) || !ok(o.r)) throw new ToolError("n and r must be whole numbers from 0 to 5,000.");
    const [n, r] = [BigInt(o.n), BigInt(o.r)];
    const rep = n ** r;
    const multi = n + r - 1n >= 0n && n > 0n ? fall(n + r - 1n, r) / fact(r) : r === 0n ? 1n : 0n;
    if (r > n)
      return {
        primary: { label: "nCr", value: "0" },
        rows: [
          ["nPr", "0"],
          ["With repetition, ordered (nʳ)", show(rep)],
          ["With repetition, unordered", show(multi)],
        ],
        note: "You can't pick more than n without repeating.",
      };
    const P = fall(n, r);
    return {
      primary: { label: "nCr (order doesn't matter)", value: show(P / fact(r)) },
      rows: [
        ["nPr (order matters)", show(P)],
        ["With repetition, ordered (nʳ)", show(rep)],
        ["With repetition, unordered", show(multi)],
        ["Formula", `${o.n}! ÷ (${o.r}! × ${o.n - o.r}!)`],
      ],
    };
  },
  examples: [
    {
      name: "10 choose 3",
      input: null,
      expect: (o) =>
        o.primary.value === "120" &&
        row(o, "nPr (order matters)") === "720" &&
        row(o, "With repetition, ordered (nʳ)") === "1,000" &&
        row(o, "With repetition, unordered") === "220",
    },
    {
      name: "lottery 49 choose 6",
      input: null,
      opts: { n: 49, r: 6 },
      expect: (o) => o.primary.value === "13,983,816",
    },
    {
      name: "edge: huge",
      input: null,
      opts: { n: 1000, r: 500 },
      expect: (o) => o.primary.value.startsWith("2.702882409 × 10^299"),
    },
    {
      name: "edge: r bigger than n",
      input: null,
      opts: { n: 3, r: 5 },
      expect: (o) => o.primary.value === "0" && row(o, "With repetition, unordered") === "21",
    },
    { name: "invalid: fraction", input: null, opts: { n: 2.5 }, error: "whole numbers" },
  ],
});
export default def;
