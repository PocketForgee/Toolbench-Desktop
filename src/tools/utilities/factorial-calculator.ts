import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { n: number };

const def = calc<Opt>({
  id: "factorial-calculator",
  name: "Factorial Calculator",
  category: "Utilities",
  keywords: ["factorial", "n!", "factorial calculator", "trailing zeros", "big factorial"],
  about: "n! exactly, every digit, for n up to 5,000, with its digit count and trailing zeros.",
  options: { defaults: { n: 25 }, fields: [{ key: "n", label: "n", type: "number", min: 0, max: 5000, step: 1 }] },
  async run(_, { n }) {
    if (!Number.isInteger(n) || n < 0) throw new ToolError("Enter a whole number, 0 or more.");
    if (n > 5000) throw new ToolError("Enter 5,000 or less (5,000! already has 16,326 digits).");
    let f = 1n;
    for (let i = 2n; i <= BigInt(n); i++) f *= i;
    const s = f.toString();
    let zeros = 0;
    for (let p = 5; p <= n; p *= 5) zeros += Math.floor(n / p);
    const short = s.length <= 24 ? s : `${s[0]}.${s.slice(1, 10)} × 10^${s.length - 1}`;
    const lines = s.match(/.{1,60}/g)!;
    return {
      primary: { label: `${n}!`, value: short },
      rows: [
        ["Digits", s.length.toLocaleString("en-US")],
        ["Trailing zeros", String(zeros)],
      ],
      ...(s.length > 24 ? { table: { caption: "Every digit", head: ["Digits"], rows: lines.map((l) => [l]) } } : {}),
    };
  },
  examples: [
    {
      name: "25! = 15511210043330985984000000",
      input: null,
      expect: (o) =>
        o.primary.value === "1.551121004 × 10^25" &&
        row(o, "Trailing zeros") === "6" &&
        o.table!.rows[0]![0] === "15511210043330985984000000",
    },
    {
      name: "20! fits: 2432902008176640000",
      input: null,
      opts: { n: 20 },
      expect: (o) => o.primary.value === "2432902008176640000",
    },
    { name: "edge: 0! = 1", input: null, opts: { n: 0 }, expect: (o) => o.primary.value === "1" },
    { name: "invalid: 3.5", input: null, opts: { n: 3.5 }, error: "whole number" },
  ],
});
export default def;
