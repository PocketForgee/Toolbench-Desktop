import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { bigInt, factorize } from "../_lib/num";
import { sup } from "./significant-figures-calculator";

type Opt = { n: string };

const group = (x: bigint) => x.toLocaleString("en-US");

// Trial division then Pollard's rho (shared with the prime checker). Checks: 360 = 2³ × 3² × 5, 24 divisors summing to
// 1,170, φ = 96; 600851475143 = 71 × 839 × 1471 × 6857.
const def = calc<Opt>({
  id: "prime-factorization",
  name: "Prime Factorization",
  category: "Math",
  keywords: [
    "prime factorization",
    "prime factors",
    "factor tree",
    "divisors of a number",
    "number of factors",
    "euler totient",
  ],
  about:
    "Break a whole number into its prime factors, with exponents, and list its divisors, how many there are, their sum and Euler's totient. Works up to 24 digits.",
  options: {
    defaults: { n: "360" },
    fields: [{ key: "n", label: "Whole number", type: "text", placeholder: "360" }],
  },
  async run(_, o) {
    const n = bigInt(o.n, "a whole number", 24);
    if (n < 2n) throw new ToolError("Enter a whole number of 2 or more.");
    const fs = factorize(n);
    const count = fs.reduce((a, [, e]) => a * BigInt(e + 1), 1n);
    const sum = fs.reduce((a, [p, e]) => a * ((p ** BigInt(e + 1) - 1n) / (p - 1n)), 1n);
    const phi = fs.reduce((a, [p, e]) => a * (p - 1n) * p ** BigInt(e - 1), 1n);
    const rows: [string, string][] = [
      ["With powers", fs.map(([p, e]) => (e > 1 ? `${p}^${e}` : String(p))).join(" × ")],
      ["Prime?", fs.length === 1 && fs[0]![1] === 1 ? "yes" : "no"],
      ["Number of divisors", group(count)],
      ["Sum of divisors", group(sum)],
      ["Euler's totient φ(n)", group(phi)],
    ];
    if (count <= 300n) {
      let ds = [1n];
      for (const [p, e] of fs) ds = ds.flatMap((d) => Array.from({ length: e + 1 }, (_, k) => d * p ** BigInt(k)));
      rows.push(["Divisors", ds.sort((a, b) => (a < b ? -1 : 1)).join(", ")]);
    }
    return {
      primary: { label: `${group(n)} =`, value: fs.map(([p, e]) => `${p}${e > 1 ? sup(e) : ""}`).join(" × ") },
      rows,
    };
  },
  examples: [
    {
      name: "360",
      input: null,
      expect: (o) =>
        o.primary.value === "2³ × 3² × 5" &&
        row(o, "Number of divisors") === "24" &&
        row(o, "Sum of divisors") === "1,170" &&
        row(o, "Euler's totient φ(n)") === "96" &&
        row(o, "Divisors")!.endsWith("120, 180, 360"),
    },
    {
      name: "a prime",
      input: null,
      opts: { n: "97" },
      expect: (o) => o.primary.value === "97" && row(o, "Prime?") === "yes",
    },
    {
      name: "Project Euler 3",
      input: null,
      opts: { n: "600,851,475,143" },
      expect: (o) => o.primary.value === "71 × 839 × 1471 × 6857",
    },
    {
      name: "edge: 2^64 + 1",
      input: null,
      opts: { n: "18446744073709551617" },
      expect: (o) => o.primary.value === "274177 × 67280421310721",
    },
    { name: "invalid: 1", input: null, opts: { n: "1" }, error: "2 or more" },
  ],
});
export default def;
