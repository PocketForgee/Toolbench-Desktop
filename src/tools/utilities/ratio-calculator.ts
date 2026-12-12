import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { gcd } from "../_lib/num";

type Opt = { a: number; b: number; total: number };

/** Decimals to whole numbers by scaling with 10^k (up to 9 decimals), then divide by the GCD. */
export function simplify(a: number, b: number): [bigint, bigint] {
  const k = Math.min(9, Math.max(...[a, b].map((n) => (String(n).split(".")[1] ?? "").length)));
  const A = BigInt(Math.round(a * 10 ** k));
  const B = BigInt(Math.round(b * 10 ** k));
  const g = gcd(A, B) || 1n;
  return [A / g, B / g];
}

const def = calc<Opt>({
  id: "ratio-calculator",
  name: "Ratio Calculator",
  category: "Utilities",
  keywords: ["ratio", "simplify ratio", "ratio calculator", "split in ratio", "aspect", "divide in ratio"],
  about: "Simplifies a ratio (1.5 : 2.5 is 3 : 5) and splits a total in that ratio.",
  options: {
    defaults: { a: 1.5, b: 2.5, total: 4000 },
    fields: [
      { key: "a", label: "A", type: "number" },
      { key: "b", label: "B", type: "number" },
      { key: "total", label: "Total to split", type: "number" },
    ],
  },
  async run(_, { a, b, total }) {
    if (!(a > 0 && b > 0 && a < 1e12 && b < 1e12)) throw new ToolError("Enter two numbers above 0.");
    const [x, y] = simplify(a, b);
    const rows: [string, string][] = [
      ["As 1 : n", `1 : ${fmtSig(b / a)}`],
      ["As n : 1", `${fmtSig(a / b)} : 1`],
      ["A's share", `${fmtSig((a / (a + b)) * 100)}%`],
    ];
    if (Number.isFinite(total) && total !== 0)
      rows.push(["Split of " + fmtSig(total), `${fmtSig((total * a) / (a + b))} and ${fmtSig((total * b) / (a + b))}`]);
    return { primary: { label: "simplest form", value: `${x} : ${y}` }, rows };
  },
  examples: [
    { name: "1.5 : 2.5 is 3 : 5", input: null, expect: (o) => o.primary.value === "3 : 5" },
    {
      name: "split 4,000 as 1,500 and 2,500",
      input: null,
      expect: (o) => row(o, "Split of 4,000") === "1,500 and 2,500",
    },
    {
      name: "edge: 1920 : 1080 is 16 : 9",
      input: null,
      opts: { a: 1920, b: 1080 },
      expect: (o) => o.primary.value === "16 : 9",
    },
    { name: "invalid: a zero", input: null, opts: { a: 0, b: 3 }, error: "above 0" },
  ],
});
export default def;
