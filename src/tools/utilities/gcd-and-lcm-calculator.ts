import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { babs, bigInt, gcd } from "../_lib/num";

type Opt = { list: string };

const def = calc<Opt>({
  id: "gcd-and-lcm-calculator",
  name: "GCD & LCM Calculator",
  category: "Utilities",
  keywords: ["gcd", "lcm", "hcf", "greatest common divisor", "least common multiple", "highest common factor"],
  about: "Greatest common divisor (HCF) and least common multiple of two or more whole numbers, exact for any size.",
  options: {
    defaults: { list: "12, 18, 30" },
    fields: [{ key: "list", label: "Whole numbers", type: "text", placeholder: "12, 18, 30" }],
  },
  async run(_, { list }) {
    const parts = String(list ?? "")
      .split(/[\s,;]+/)
      .filter(Boolean);
    if (parts.length < 2) throw new ToolError("Enter at least two whole numbers.");
    if (parts.length > 1000) throw new ToolError("Enter up to 1,000 numbers.");
    const xs = parts.map((p) => bigInt(p, "whole numbers", 60));
    if (xs.some((x) => x === 0n)) throw new ToolError("0 has no LCM; leave it out.");
    const g = xs.reduce((a, b) => gcd(a, b));
    let l = babs(xs[0]!);
    for (const x of xs.slice(1)) {
      l = (l / gcd(l, x)) * babs(x);
      if (l.toString().length > 2000) throw new ToolError("The LCM has over 2,000 digits.");
    }
    return {
      primary: { label: "greatest common divisor (HCF)", value: String(g) },
      rows: [
        ["Least common multiple", String(l)],
        ["Coprime", g === 1n ? "yes" : "no"],
      ],
    };
  },
  examples: [
    {
      name: "12, 18, 30: GCD 6, LCM 180",
      input: null,
      expect: (o) => o.primary.value === "6" && row(o, "Least common multiple") === "180",
    },
    {
      name: "coprime 8 and 15",
      input: null,
      opts: { list: "8 15" },
      expect: (o) => o.primary.value === "1" && row(o, "Coprime") === "yes",
    },
    {
      name: "edge: big numbers stay exact",
      input: null,
      opts: { list: "123456789012345678901234567890, 987654321098765432109876543210" },
      expect: (o) => o.primary.value === "9000000000900000000090",
    },
    { name: "invalid: one number", input: null, opts: { list: "12" }, error: "at least two" },
  ],
});
export default def;
