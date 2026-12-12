import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { money } from "../_lib/money";

type Opt = { unit: string; daily: number; days: number; eco: number; price: number };

// Regular driving: fuel = distance ÷ economy (or × L/100 km ÷ 100), by day, month and year (12 months).
// Check: 40 km a day, 22 days a month, 15 km/L, 105 a litre → 2.67 L, 280.00 a day; 6,160.00 a month; 7.00 a km.
const def = calc<Opt>({
  id: "fuel-cost-calculator",
  name: "Fuel Cost Calculator",
  category: "Utilities",
  keywords: [
    "fuel cost calculator",
    "petrol cost per month",
    "commute cost",
    "gas cost per mile",
    "diesel cost",
    "cost per km",
  ],
  about:
    "What your regular driving costs in fuel: per day, month and year, and per km or mile, from your distance, mileage and fuel price.",
  options: {
    defaults: { unit: "kmpl", daily: 40, days: 22, eco: 15, price: 105 },
    fields: [
      {
        key: "unit",
        label: "Units",
        type: "segmented",
        choices: [
          ["kmpl", "km, km/L"],
          ["l100", "km, L/100 km"],
          ["mpg", "miles, mpg (US)"],
        ],
      },
      { key: "daily", label: "Distance a day", type: "number", min: 0.1, max: 5000 },
      { key: "days", label: "Driving days a month", type: "number", min: 1, max: 31, step: 1 },
      { key: "eco", label: "Fuel economy", type: "number", min: 0.1, max: 500, step: 0.1 },
      {
        key: "price",
        label: "Fuel price (a litre, or a gallon for mpg)",
        type: "number",
        min: 0,
        max: 100000,
        step: 0.01,
      },
    ],
  },
  async run(_, o) {
    if (!["kmpl", "l100", "mpg"].includes(o.unit)) throw new ToolError("Pick units.");
    const d = num(o.daily, "Distance", 0.1, 5000);
    const eco = num(o.eco, "Fuel economy", 0.1, 500);
    const fuel = o.unit === "l100" ? (d * eco) / 100 : d / eco;
    const cost = fuel * num(o.price, "Fuel price", 0, 100000);
    const days = num(o.days, "Days", 1, 31);
    const u = o.unit === "mpg" ? ["gallons", "mile"] : ["litres", "km"];
    return {
      primary: { label: "a month", value: money(cost * days) },
      rows: [
        ["A day", `${money(cost)} (${fuel.toFixed(2)} ${u[0]})`],
        ["A year", money(cost * days * 12)],
        [`Per ${u[1]}`, money(cost / d)],
        ["Fuel a month", `${(fuel * days).toFixed(1)} ${u[0]}`],
      ],
    };
  },
  examples: [
    {
      name: "40 km commute",
      input: null,
      expect: (o) =>
        o.primary.value === "6,160.00" && row(o, "A day") === "280.00 (2.67 litres)" && row(o, "Per km") === "7.00",
    },
    {
      name: "US: 30 miles a day at 28 mpg",
      input: null,
      opts: { unit: "mpg", daily: 30, days: 20, eco: 28, price: 3.4 },
      expect: (o) => o.primary.value === "72.86",
    },
    {
      name: "edge: L/100 km",
      input: null,
      opts: { unit: "l100", eco: 5 },
      expect: (o) => row(o, "A day") === "210.00 (2.00 litres)",
    },
    { name: "invalid: no distance", input: null, opts: { daily: 0 }, error: "Distance" },
  ],
});
export default def;
