import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { bigInt } from "../_lib/num";

type Opt = { a: string; n: string };

const def = calc<Opt>({
  id: "modulo-calculator",
  name: "Modulo Calculator",
  category: "Utilities",
  keywords: ["modulo", "mod", "remainder", "a mod n", "modulus", "negative modulo"],
  about:
    "a mod n for whole numbers of any size, showing both conventions: floored (maths, Python) and truncated (C, JavaScript %).",
  options: {
    defaults: { a: "-17", n: "5" },
    fields: [
      { key: "a", label: "a", type: "text" },
      { key: "n", label: "n", type: "text" },
    ],
  },
  async run(_, { a, n }) {
    const A = bigInt(a, "a whole number for a");
    const N = bigInt(n, "a whole number for n");
    if (N === 0n) throw new ToolError("n can't be 0.");
    const t = A % N;
    const f = t !== 0n && t < 0n !== N < 0n ? t + N : t;
    const q = (A - f) / N;
    return {
      primary: { label: `${A} mod ${N} (floored, maths)`, value: String(f) },
      rows: [
        ["Truncated (C, JavaScript %)", String(t)],
        ["Quotient (floored)", String(q)],
        ["Check", `${q} × ${N} + ${f} = ${A}`],
      ],
    };
  },
  examples: [
    {
      name: "−17 mod 5 is 3 (and −2 in C)",
      input: null,
      expect: (o) => o.primary.value === "3" && row(o, "Truncated (C, JavaScript %)") === "-2",
    },
    {
      name: "17 mod 5 is 2",
      input: null,
      opts: { a: "17" },
      expect: (o) => o.primary.value === "2" && row(o, "Quotient (floored)") === "3",
    },
    {
      name: "edge: 30-digit numbers",
      input: null,
      opts: { a: "123456789012345678901234567890", n: "97" },
      expect: (o) => o.primary.value === String(123456789012345678901234567890n % 97n),
    },
    { name: "invalid: mod 0", input: null, opts: { n: "0" }, error: "can't be 0" },
  ],
});
export default def;
