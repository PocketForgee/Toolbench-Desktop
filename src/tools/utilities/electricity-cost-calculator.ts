import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { money } from "../_lib/money";

type Opt = { items: string; tariff: number; fixed: number };

/** "Fan, 75, 10" or "AC 1.5 ton, 1500, 6, 2" → name, watts, hours a day, how many. */
export function appliances(text: string) {
  return String(text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const p = l.split(",").map((s) => s.trim());
      const [w, h, q = "1"] = p.slice(1).map(Number).length >= 2 ? p.slice(1) : [];
      const watts = Number(w);
      const hours = Number(h);
      const qty = Number(q);
      if (
        p.length < 3 ||
        !Number.isFinite(watts) ||
        watts <= 0 ||
        watts > 1e6 ||
        !Number.isFinite(hours) ||
        hours < 0 ||
        hours > 24 ||
        !Number.isInteger(qty) ||
        qty < 1 ||
        qty > 1000
      )
        throw new ToolError(`Write each as "name, watts, hours a day, how many" ("${l.slice(0, 30)}").`);
      return { name: p[0] || "Appliance", watts, hours, qty, kwh: (watts * hours * qty) / 1000 };
    });
}

// kWh a day = watts × hours × count ÷ 1000; a month is 30 days. Check: fan 75 W 10 h ×3 (2.25 kWh), fridge 150 W
// 24 h at a third duty… entered as 8 h (1.2), LED 9 W 6 h ×8 (0.432), AC 1500 W 6 h (9) → 12.882 kWh a day,
// 386.46 kWh a month; at 8 a unit + 100 fixed → 3,191.68.
const def = calc<Opt>({
  id: "electricity-cost-calculator",
  name: "Electricity Cost Calculator",
  category: "Utilities",
  keywords: [
    "electricity cost calculator",
    "electricity bill calculator",
    "power consumption",
    "kwh cost",
    "appliance energy use",
    "units per month",
  ],
  about:
    "What your appliances cost to run: list them with their watts and hours a day to see units (kWh) and cost per day, month and year, and which ones use the most.",
  options: {
    defaults: {
      items:
        "Ceiling fan, 75, 10, 3\nFridge (runs about a third of the time), 150, 8\nLED bulb, 9, 6, 8\nAC 1.5 ton, 1500, 6",
      tariff: 8,
      fixed: 100,
    },
    fields: [
      { key: "items", label: "Appliances: name, watts, hours a day, how many", type: "text", multiline: true },
      { key: "tariff", label: "Price per unit (kWh)", type: "number", min: 0, max: 1000, step: 0.01 },
      { key: "fixed", label: "Fixed charge a month", type: "number", min: 0, max: 1e7 },
    ],
  },
  async run(_, o) {
    const list = appliances(o.items);
    if (!list.length) throw new ToolError("Add an appliance.");
    if (list.length > 100) throw new ToolError("Up to 100 appliances.");
    const rate = num(o.tariff, "Price per unit", 0, 1000);
    const day = list.reduce((a, x) => a + x.kwh, 0);
    const month = day * 30;
    const total = month * rate + num(o.fixed, "Fixed charge", 0, 1e7);
    return {
      primary: { label: "a month", value: money(total) },
      rows: [
        ["Units a day", `${day.toFixed(2)} kWh`],
        ["Units a month", `${month.toFixed(1)} kWh`],
        ["A year", money(total * 12)],
      ],
      table: {
        caption: "By appliance, biggest first",
        head: ["Appliance", "kWh a day", "Cost a month", "Share"],
        rows: [...list]
          .sort((a, b) => b.kwh - a.kwh)
          .map((x) => [
            x.qty > 1 ? `${x.name} ×${x.qty}` : x.name,
            x.kwh.toFixed(2),
            money(x.kwh * 30 * rate),
            `${day ? Math.round((x.kwh / day) * 100) : 0}%`,
          ]),
      },
      note: "Slab tariffs charge more per unit as use rises: check your bill's rates. A month here is 30 days.",
    };
  },
  examples: [
    {
      name: "four kinds of appliance",
      input: null,
      expect: (o) =>
        o.primary.value === "3,191.68" &&
        row(o, "Units a day") === "12.88 kWh" &&
        o.table!.rows[0]![0] === "AC 1.5 ton" &&
        o.table!.rows[0]![3] === "70%",
    },
    {
      name: "one heater",
      input: null,
      opts: { items: "Heater, 2000, 3", fixed: 0 },
      expect: (o) => o.primary.value === "1,440.00",
    },
    { name: "edge: free power", input: null, opts: { tariff: 0, fixed: 0 }, expect: (o) => o.primary.value === "0.00" },
    { name: "invalid: 30 hours a day", input: null, opts: { items: "Fan, 75, 30" }, error: "hours a day" },
  ],
});
export default def;
