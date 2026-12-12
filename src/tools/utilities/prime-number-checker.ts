import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { bigInt, factorize, isPrime } from "../_lib/num";

type Opt = { n: string };

const step = (n: bigint, d: bigint) => {
  for (let m = n + d; m > 1n; m += d) if (isPrime(m)) return m;
  return null;
};

const def = calc<Opt>({
  id: "prime-number-checker",
  name: "Prime Number Checker",
  category: "Utilities",
  keywords: ["prime number", "is it prime", "prime checker", "next prime", "composite", "primality test"],
  about:
    "Says whether a whole number is prime (exact up to 24 digits), its factors if not, and the primes either side.",
  options: { defaults: { n: "97" }, fields: [{ key: "n", label: "Number", type: "text", placeholder: "97" }] },
  async run(_, { n }) {
    const v = bigInt(n, "a whole number", 24);
    if (v < 0n) throw new ToolError("Enter 0 or more.");
    const prime = isPrime(v);
    const f = !prime && v > 1n ? factorize(v) : [];
    const prev = v > 2n ? step(v, -1n) : null;
    return {
      primary: { label: `${v} is`, value: prime ? "prime" : v < 2n ? "neither prime nor composite" : "not prime" },
      rows: [
        ...(f.length
          ? [["Factors", f.map(([p, k]) => (k > 1 ? `${p}^${k}` : String(p))).join(" × ")] as [string, string]]
          : []),
        ["Previous prime", prev ? String(prev) : "none"],
        ["Next prime", String(step(v, 1n))],
      ],
    };
  },
  examples: [
    { name: "97 is prime", input: null, expect: (o) => o.primary.value === "prime" && row(o, "Next prime") === "101" },
    { name: "91 = 7 × 13", input: null, opts: { n: "91" }, expect: (o) => row(o, "Factors") === "7 × 13" },
    {
      name: "edge: a 19-digit Mersenne prime 2^61 − 1",
      input: null,
      opts: { n: "2305843009213693951" },
      expect: (o) => o.primary.value === "prime",
    },
    { name: "edge: 1 is neither", input: null, opts: { n: "1" }, expect: (o) => o.primary.value.startsWith("neither") },
    { name: "invalid: a decimal", input: null, opts: { n: "7.5" }, error: "whole number" },
  ],
});
export default def;
