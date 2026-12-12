import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { fracText, fromDecimal, mixed, Q } from "../_lib/rational";

type Opt = { dec: string; maxDen: number };

/** Best rational approximations with denominator ≤ max: continued-fraction convergents (Khinchin, ch. 2). */
export function approx(x: Q, maxDen: bigint): Q {
  let [h0, h1, k0, k1] = [0n, 1n, 1n, 0n];
  let { p, q } = x;
  for (let i = 0; i < 200 && q !== 0n; i++) {
    let a = p / q;
    if (p < 0n && p % q !== 0n) a -= 1n; // floor for negatives
    const k2 = a * k1 + k0;
    if (k2 > maxDen) {
      // Best semiconvergent within the limit.
      const t = (maxDen - k0) / k1;
      const cand = Q(t * h1 + h0, t * k1 + k0);
      const conv = Q(h1, k1);
      const err = (r: Q) => {
        const d = r.p * x.q - x.p * r.q;
        return d < 0n ? -d : d;
      };
      return err(cand) * conv.q < err(conv) * cand.q ? cand : conv;
    }
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, k2];
    [p, q] = [q, p - a * q];
  }
  return Q(h1, k1);
}

const def = calc<Opt>({
  id: "decimal-to-fraction",
  name: "Decimal to Fraction",
  category: "Math",
  keywords: [
    "decimal to fraction",
    "repeating decimal",
    "0.375 as fraction",
    "recurring decimal",
    "convert decimal",
    "approximate fraction",
  ],
  about:
    "Turns a decimal into an exact fraction (0.375 is 3/8; write repeating digits in brackets: 0.1(6) is 1/6), plus the closest fraction with a small denominator.",
  options: {
    defaults: { dec: "0.1(6)", maxDen: 100 },
    fields: [
      { key: "dec", label: "Decimal", type: "text", placeholder: "0.375 or 0.(3)" },
      { key: "maxDen", label: "Largest denominator for the approximation", type: "number", min: 1, step: 1 },
    ],
  },
  async run(_, { dec, maxDen }) {
    const x = fromDecimal(
      String(dec ?? "")
        .replace(/−/g, "-")
        .replace(/,/g, "."),
    );
    if (!Number.isInteger(maxDen) || maxDen < 1 || maxDen > 1e12)
      throw new ToolError("The largest denominator must be a whole number from 1 to 10¹².");
    const a = approx(x, BigInt(maxDen));
    const off = Math.abs(Number(a.p) / Number(a.q) - Number(x.p) / Number(x.q));
    return {
      primary: { label: "exactly", value: fracText(x) },
      rows: [
        ["Mixed number", mixed(x)],
        [`Closest with denominator ≤ ${maxDen}`, `${fracText(a)}${off ? ` (off by ${off.toPrecision(2)})` : ""}`],
      ],
    };
  },
  examples: [
    { name: "0.1(6) is 1/6", input: null, expect: (o) => o.primary.value === "1/6" },
    { name: "0.375 is 3/8", input: null, opts: { dec: "0.375" }, expect: (o) => o.primary.value === "3/8" },
    {
      name: "edge: π to 3.14159265 ≈ 355/113",
      input: null,
      opts: { dec: "3.14159265", maxDen: 200 },
      expect: (o) =>
        (row(o, "Closest with denominator ≤ 200") ?? "").startsWith("355/113") && row(o, "Mixed number") !== undefined,
    },
    { name: "invalid: two points", input: null, opts: { dec: "1.2.3" }, error: "isn't a decimal" },
  ],
});
export default def;
