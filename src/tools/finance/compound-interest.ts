import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { amount, d, fvLump, rate, years } from "../_lib/fin";
import { money } from "../_lib/money";

type Opt = { p: number; r: number; t: number; k: number; add: number };

// A = P(1 + r/k)^(kt); monthly additions at each month end grow at the same effective monthly rate.
// Cross-checks: Investor.gov compound interest calculator (SEC): 10,000 at 5% for 10 years yearly → 16,288.95,
// monthly → 16,470.09; SBI FD calculator: 1,00,000 at 7% for 1 year, quarterly → 1,07,185.90.
// Rounding: half up to 2 decimals at display only.
const def = calc<Opt>({
  id: "compound-interest",
  name: "Compound Interest",
  category: "Finance",
  keywords: ["compound interest", "interest on interest", "compounding", "future value", "monthly compounding"],
  about:
    "What money grows to with interest added to interest: yearly, half-yearly, quarterly, monthly or daily, with optional monthly additions.",
  options: {
    defaults: { p: 10000, r: 5, t: 10, k: 1, add: 0 },
    fields: [
      { key: "p", label: "Starting amount", type: "number", min: 0 },
      { key: "r", label: "Interest rate", type: "number", min: 0, max: 50, step: 0.1, unit: "% a year" },
      { key: "t", label: "Time", type: "number", min: 0, step: 0.5, unit: "years" },
      {
        key: "k",
        label: "Compounded",
        type: "select",
        choices: [
          ["1", "Yearly"],
          ["2", "Half-yearly"],
          ["4", "Quarterly"],
          ["12", "Monthly"],
          ["365", "Daily"],
        ],
      },
      { key: "add", label: "Add every month", type: "number", min: 0 },
    ],
  },
  async run(_, o) {
    const P = amount(o.p, "Starting amount");
    const r = rate(o.r);
    const t = years(o.t, "Time", 100);
    const k = Number(o.k);
    if (![1, 2, 4, 12, 365].includes(k)) throw new ToolError("Pick how often interest is added.");
    const add = Number.isFinite(o.add) ? amount(o.add, "Monthly addition") : d(0);
    let A = fvLump(P, r, t, k);
    const months = Math.round(t * 12);
    if (!add.isZero()) {
      // Effective monthly rate from the compounding frequency.
      const im = r
        .div(100 * k)
        .plus(1)
        .pow(d(k).div(12))
        .minus(1);
      A = A.plus(im.isZero() ? add.mul(months) : add.mul(im.plus(1).pow(months).minus(1)).div(im));
    }
    const put = P.plus(add.mul(months));
    return {
      primary: { label: `after ${t} years`, value: money(A) },
      rows: [
        ["Interest earned", money(A.minus(put))],
        ["You put in", money(put)],
        [
          "Effective yearly rate",
          `${r
            .div(100 * k)
            .plus(1)
            .pow(k)
            .minus(1)
            .mul(100)
            .toDecimalPlaces(4)}%`,
        ],
      ],
    };
  },
  examples: [
    {
      name: "Investor.gov: 10,000 at 5%, 10 years, yearly",
      input: null,
      expect: (o) => o.primary.value === "16,288.95" && row(o, "Interest earned") === "6,288.95",
    },
    {
      name: "Investor.gov: same, monthly",
      input: null,
      opts: { k: 12 as never },
      expect: (o) => o.primary.value === "16,470.09",
    },
    {
      name: "SBI: 1,00,000 at 7% for 1 year, quarterly",
      input: null,
      opts: { p: 100000, r: 7, t: 1, k: 4 as never },
      expect: (o) => o.primary.value === "107,185.90" && row(o, "Effective yearly rate") === "7.1859%",
    },
    {
      name: "edge: 0% with additions just sums",
      input: null,
      opts: { p: 0, r: 0, t: 1, add: 100 },
      expect: (o) => o.primary.value === "1,200.00",
    },
    { name: "invalid: rate 80%", input: null, opts: { r: 80 }, error: "from 0 to 50%" },
  ],
});
export default def;
