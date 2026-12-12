import { calc, row } from "../_lib/calc";
import { amount, D0 } from "../_lib/fin";
import { D, money } from "../_lib/money";

type Opt = { basic: number; hra: number; rent: number; metro: boolean };

// s.10(13A) with rule 2A: exempt HRA = least of (1) HRA received, (2) rent paid − 10% of basic + DA, (3) 50% of
// basic + DA in Delhi, Mumbai, Kolkata, Chennai (40% elsewhere). Old regime only; the new regime gives no HRA exemption.
// Cross-checks (monthly): basic 50,000, HRA 25,000, rent 20,000, metro → 15,000 (rent − 10%); rent 40,000 → 25,000
// (HRA received); non-metro with HRA 25,000, rent 40,000 → 20,000 (40% of basic); rent below 10% of basic → 0.
const def = calc<Opt>({
  id: "hra-exemption-calculator",
  name: "HRA Exemption Calculator",
  category: "Finance",
  keywords: ["hra exemption", "house rent allowance", "10(13a)", "hra tax", "rent receipt", "metro hra"],
  about:
    "How much of your house rent allowance is tax-free under the old regime: the least of HRA received, rent less 10% of basic, and 50% (metro) or 40% of basic.",
  region: "IN",
  options: {
    defaults: { basic: 50000, hra: 25000, rent: 20000, metro: true },
    fields: [
      { key: "basic", label: "Basic + DA", type: "number", min: 0, unit: "a month" },
      { key: "hra", label: "HRA received", type: "number", min: 0, unit: "a month" },
      { key: "rent", label: "Rent paid", type: "number", min: 0, unit: "a month" },
      { key: "metro", label: "Delhi, Mumbai, Kolkata or Chennai", type: "toggle" },
    ],
  },
  async run(_, o) {
    const basic = amount(o.basic, "Basic pay");
    const hra = amount(o.hra, "HRA");
    const a = hra;
    const b = D0(amount(o.rent, "Rent").minus(basic.div(10)));
    const c = basic.mul(o.metro === true ? 50 : 40).div(100);
    const ex = D.min(a, b, c);
    const which = ex.eq(b)
      ? "rent less 10% of basic"
      : ex.eq(a)
        ? "HRA received"
        : `${o.metro === true ? 50 : 40}% of basic`;
    return {
      primary: { label: "tax-free HRA a year", value: money(ex.mul(12)) },
      rows: [
        ["A month", money(ex)],
        ["Limited by", which],
        ["Taxable HRA a year", money(hra.minus(ex).mul(12))],
        ["Regime", "old regime only"],
      ],
    };
  },
  examples: [
    {
      name: "metro: limited by rent less 10%",
      input: null,
      expect: (o) => o.primary.value === "180,000.00" && row(o, "Taxable HRA a year") === "120,000.00",
    },
    {
      name: "higher rent: limited by HRA received",
      input: null,
      opts: { rent: 40000 },
      expect: (o) => row(o, "A month") === "25,000.00" && row(o, "Limited by") === "HRA received",
    },
    {
      name: "non-metro: 40% of basic",
      input: null,
      opts: { rent: 40000, metro: false },
      expect: (o) => row(o, "A month") === "20,000.00",
    },
    {
      name: "edge: rent under 10% of basic",
      input: null,
      opts: { rent: 4000 },
      expect: (o) => o.primary.value === "0.00",
    },
    { name: "invalid: negative rent", input: null, opts: { rent: -1 }, error: "Rent" },
  ],
});
export default def;
