import { calc, row } from "../_lib/calc";
import { amount, count, d, rate } from "../_lib/fin";
import { D, money } from "../_lib/money";

type Opt = { bill: number; tip: number; people: number; round: boolean };

// Tip = bill × %; each = (bill + tip) / people, rounded up to a whole amount when asked (the tip absorbs it).
// Cross-checks: 85.50 at 18% for 3 → tip 15.39, total 100.89, each 33.63; rounded up → 34 each, tip 16.50;
// 0% tip splits the bill.
const def = calc<Opt>({
  id: "tip-calculator",
  name: "Tip Calculator",
  category: "Finance",
  keywords: ["tip calculator", "gratuity", "how much to tip", "split tip", "restaurant tip", "service charge"],
  about: "The tip, the total and each person's share of a bill, with an option to round each share up.",
  options: {
    defaults: { bill: 85.5, tip: 18, people: 3, round: false },
    fields: [
      { key: "bill", label: "Bill", type: "number", min: 0 },
      { key: "tip", label: "Tip", type: "number", min: 0, max: 100, unit: "%" },
      { key: "people", label: "People", type: "number", min: 1, max: 100, step: 1 },
      { key: "round", label: "Round each share up", type: "toggle" },
    ],
  },
  async run(_, o) {
    const bill = amount(o.bill, "Bill");
    const n = count(o.people, "People", 1, 100);
    let tip = bill
      .mul(rate(o.tip, "Tip", 0, 100))
      .div(100)
      .toDecimalPlaces(2, D.ROUND_HALF_UP);
    let each = bill.plus(tip).div(n);
    if (o.round === true) {
      each = each.ceil();
      tip = each.mul(n).minus(bill);
    }
    return {
      primary: { label: n > 1 ? "each" : "total", value: money(n > 1 ? each : bill.plus(tip)) },
      rows: [
        ["Tip", money(tip)],
        ["Total", money(bill.plus(tip))],
        ["Tip each", money(tip.div(n))],
        ...(o.round === true
          ? [
              [
                "Tip works out to",
                `${tip
                  .div(bill.isZero() ? d(1) : bill)
                  .mul(100)
                  .toFixed(1)}%`,
              ] as [string, string],
            ]
          : []),
      ],
    };
  },
  examples: [
    {
      name: "85.50 at 18% for 3",
      input: null,
      expect: (o) => row(o, "Tip") === "15.39" && row(o, "Total") === "100.89" && o.primary.value === "33.63",
    },
    {
      name: "rounded up",
      input: null,
      opts: { round: true },
      expect: (o) => o.primary.value === "34.00" && row(o, "Tip") === "16.50",
    },
    {
      name: "edge: no tip, one person",
      input: null,
      opts: { tip: 0, people: 1 },
      expect: (o) => o.primary.value === "85.50",
    },
    { name: "invalid: 0 people", input: null, opts: { people: 0 }, error: "People" },
  ],
});
export default def;
