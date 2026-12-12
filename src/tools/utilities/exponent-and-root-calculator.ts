import { fmtSig } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { x: number; n: number };

/** Real n-th root; odd roots of negatives are real (∛−8 = −2). */
export function nthRoot(x: number, n: number) {
  if (x < 0 && Number.isInteger(n) && n % 2 !== 0) return -Math.pow(-x, 1 / n);
  return Math.pow(x, 1 / n);
}

/** 2nd, 3rd, 11th, 21st; non-whole n as "1.5th". */
const nth = (n: number) => {
  const t = fmtSig(n);
  const k = Math.abs(n) % 100;
  if (!Number.isInteger(n) || (k >= 11 && k <= 13)) return `${t}th`;
  return t + (["th", "st", "nd", "rd"][Math.abs(n) % 10] ?? "th");
};

const def = calc<Opt>({
  id: "exponent-and-root-calculator",
  name: "Exponent & Root Calculator",
  category: "Utilities",
  keywords: ["exponent", "power", "square root", "cube root", "nth root", "x to the power"],
  about: "x to the power n and the n-th root of x, with square and cube roots alongside.",
  options: {
    defaults: { x: 8, n: 3 },
    fields: [
      { key: "x", label: "x", type: "number" },
      { key: "n", label: "n (power or root)", type: "number" },
    ],
  },
  async run(_, { x, n }) {
    if (!Number.isFinite(x) || !Number.isFinite(n)) throw new ToolError("Enter x and n.");
    const p = Math.pow(x, n);
    const r = n === 0 ? NaN : nthRoot(x, n);
    const show = (v: number, why: string) => (Number.isFinite(v) ? fmtSig(v) : Number.isNaN(v) ? why : "too large");
    return {
      primary: { label: `${fmtSig(x)} to the power ${fmtSig(n)}`, value: show(p, "not a real number") },
      rows: [
        [`${nth(n)} root of ${fmtSig(x)}`, show(r, n === 0 ? "undefined" : "not a real number")],
        ["Square root", show(Math.sqrt(x), "not a real number")],
        ["Cube root", fmtSig(Math.cbrt(x))],
      ],
    };
  },
  examples: [
    {
      name: "8³ = 512, ∛8 = 2",
      input: null,
      expect: (o) => o.primary.value === "512" && row(o, "3rd root of 8") === "2",
    },
    { name: "2^0.5 = √2", input: null, opts: { x: 2, n: 0.5 }, expect: (o) => o.primary.value === "1.414213562" },
    {
      name: "edge: odd root of a negative is real",
      input: null,
      opts: { x: -27, n: 3 },
      expect: (o) => row(o, "3rd root of −27") === "−3" && row(o, "Square root") === "not a real number",
    },
    { name: "invalid: no x", input: null, opts: { x: NaN }, error: "Enter x" },
  ],
});
export default def;
