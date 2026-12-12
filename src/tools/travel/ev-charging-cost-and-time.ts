import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { money } from "../_lib/money";

type Opt = { kwh: number; from: number; to: number; power: number; eff: number; price: number; use: number };

// Energy into the battery = capacity × (to − from); from the grid = that ÷ charging efficiency; time = grid energy
// ÷ charger power (DC fast charging slows above about 80%). Checks: 60 kWh, 20 → 80%, 90% efficient, 7.2 kW, 10 a
// kWh → 40 kWh, 400.00, 5 h 33 min, 240 km at 15 kWh/100 km.
const def = calc<Opt>({
  id: "ev-charging-cost-and-time",
  name: "EV Charging Cost & Time",
  category: "Travel",
  keywords: [
    "ev charging cost",
    "electric car charging time",
    "kwh cost",
    "charge time calculator",
    "ev range added",
    "home charger",
  ],
  about:
    "What charging your electric car costs and how long it takes, from battery size, charge level, charger power and electricity price, with the range you add.",
  options: {
    defaults: { kwh: 60, from: 20, to: 80, power: 7.2, eff: 90, price: 10, use: 15 },
    fields: [
      { key: "kwh", label: "Battery (usable)", type: "number", min: 1, max: 300, step: 0.1, unit: "kWh" },
      { key: "from", label: "From", type: "number", min: 0, max: 100, unit: "%" },
      { key: "to", label: "To", type: "number", min: 1, max: 100, unit: "%" },
      { key: "power", label: "Charger power", type: "number", min: 1, max: 400, step: 0.1, unit: "kW" },
      { key: "eff", label: "Charging efficiency", type: "number", min: 50, max: 100, unit: "%" },
      { key: "price", label: "Price per kWh", type: "number", min: 0, max: 1000, step: 0.01 },
      { key: "use", label: "Car uses", type: "number", min: 5, max: 50, step: 0.1, unit: "kWh/100 km" },
    ],
  },
  async run(_, o) {
    const from = num(o.from, "From", 0, 100);
    const to = num(o.to, "To", 1, 100);
    if (to <= from) throw new ToolError("Charge to a higher level than you start from.");
    const into = (num(o.kwh, "Battery", 1, 300) * (to - from)) / 100;
    const grid = into / (num(o.eff, "Efficiency", 50, 100) / 100);
    const h = grid / num(o.power, "Charger power", 1, 400);
    return {
      primary: { label: "cost", value: money(grid * num(o.price, "Price", 0, 1000)) },
      rows: [
        ["Time", `${Math.floor(h)} h ${Math.round((h % 1) * 60)} min`],
        ["Energy from the grid", `${grid.toFixed(1)} kWh`],
        ["Into the battery", `${into.toFixed(1)} kWh`],
        ["Range added", `about ${Math.round((into / num(o.use, "Consumption", 5, 50)) * 100)} km`],
      ],
      note: "Fast DC chargers slow down above about 80%, so the last part takes longer than this.",
    };
  },
  examples: [
    {
      name: "60 kWh, 20 → 80% at 7.2 kW",
      input: null,
      expect: (o) =>
        o.primary.value === "400.00" && row(o, "Time") === "5 h 33 min" && row(o, "Range added") === "about 240 km",
    },
    { name: "50 kW DC", input: null, opts: { power: 50 }, expect: (o) => row(o, "Time") === "0 h 48 min" },
    { name: "edge: free charging", input: null, opts: { price: 0 }, expect: (o) => o.primary.value === "0.00" },
    { name: "invalid: down not up", input: null, opts: { from: 80, to: 20 }, error: "higher level" },
  ],
});
export default def;
