import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { money } from "../_lib/money";

type Opt = {
  unit: string;
  dist: number;
  round: boolean;
  eco: number;
  price: number;
  tolls: number;
  other: number;
  people: number;
};

// Fuel = distance ÷ economy (or × L/100 km ÷ 100); cost = fuel × price + tolls + other, split between people.
// Checks: 450 km each way at 15 km/L and 105 a litre → 60 L, 6,300; + 800 tolls → 7,100; 4 people → 1,775 each;
// 300 miles at 30 mpg and 3.50 a gallon → 35.00.
const def = calc<Opt>({
  id: "trip-cost-calculator",
  name: "Trip Cost Calculator",
  category: "Travel",
  keywords: [
    "trip cost",
    "fuel cost calculator",
    "road trip cost",
    "petrol cost for trip",
    "cost per person",
    "gas money",
  ],
  about: "What a road trip costs in fuel, tolls and extras, one way or return, and each person's share.",
  options: {
    defaults: { unit: "kmpl", dist: 450, round: true, eco: 15, price: 105, tolls: 800, other: 0, people: 4 },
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
      { key: "dist", label: "Distance one way", type: "number", min: 0.1, max: 100000 },
      { key: "round", label: "Return trip", type: "toggle" },
      { key: "eco", label: "Fuel economy", type: "number", min: 0.1, max: 500, step: 0.1 },
      {
        key: "price",
        label: "Fuel price (a litre, or a gallon for mpg)",
        type: "number",
        min: 0,
        max: 100000,
        step: 0.01,
      },
      { key: "tolls", label: "Tolls and parking", type: "number", min: 0, max: 1e9 },
      { key: "other", label: "Other costs (food, stay)", type: "number", min: 0, max: 1e9 },
      { key: "people", label: "People sharing", type: "number", min: 1, max: 100, step: 1 },
    ],
  },
  async run(_, o) {
    if (!["kmpl", "l100", "mpg"].includes(o.unit)) throw new ToolError("Pick units.");
    const d = num(o.dist, "Distance", 0.1, 100000) * (o.round === true ? 2 : 1);
    const eco = num(o.eco, "Fuel economy", 0.1, 500);
    const fuel = o.unit === "l100" ? (d * eco) / 100 : d / eco;
    const fuelCost = fuel * num(o.price, "Fuel price", 0, 100000);
    const total = fuelCost + num(o.tolls, "Tolls", 0, 1e9) + num(o.other, "Other", 0, 1e9);
    const people = num(o.people, "People", 1, 100);
    return {
      primary: { label: people > 1 ? "each person" : "total", value: money(total / people) },
      rows: [
        ["Distance", `${d.toLocaleString("en-US")} ${o.unit === "mpg" ? "miles" : "km"}`],
        ["Fuel", `${fuel.toFixed(1)} ${o.unit === "mpg" ? "gallons" : "litres"}`],
        ["Fuel cost", money(fuelCost)],
        ...(people > 1 ? [["Total", money(total)] as [string, string]] : []),
      ],
    };
  },
  examples: [
    {
      name: "450 km return, 4 people",
      input: null,
      expect: (o) =>
        o.primary.value === "1,775.00" && row(o, "Fuel") === "60.0 litres" && row(o, "Total") === "7,100.00",
    },
    {
      name: "US: 300 miles at 30 mpg",
      input: null,
      opts: { unit: "mpg", dist: 300, round: false, eco: 30, price: 3.5, tolls: 0, people: 1 },
      expect: (o) => o.primary.value === "35.00",
    },
    {
      name: "edge: L/100 km",
      input: null,
      opts: { unit: "l100", eco: 6.5, round: false, tolls: 0, people: 1, price: 100 },
      expect: (o) => row(o, "Fuel") === "29.3 litres",
    },
    { name: "invalid: 0 economy", input: null, opts: { eco: 0 }, error: "Fuel economy" },
  ],
});
export default def;
