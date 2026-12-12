import { calc, num, buy, row } from "../_lib/calc";

type Opt = { kwh: number; sun: number; derate: number; panel: number; days: number; dod: number; area: number };

// Array (kW) = daily use ÷ (peak sun hours × system derate). Panels = array ÷ panel watts, rounded up. Battery for
// off-grid = daily use × days of autonomy ÷ usable depth. Cross-checks: 10 kWh a day, 5 sun hours, 0.8 → 2.5 kW →
// 7 panels of 400 W (2.8 kW), about 336 kWh a month; 1 day of battery at 80% → 12.5 kWh.
const def = calc<Opt>({
  id: "solar-panel-sizing",
  name: "Solar Panel Sizing",
  category: "Home & DIY",
  keywords: [
    "solar panel calculator",
    "how many solar panels",
    "solar system size",
    "kw solar",
    "peak sun hours",
    "off grid battery",
  ],
  about:
    "Size a solar system from your daily electricity use and sun hours: kW, number of panels, roof area, monthly output and off-grid battery.",
  options: {
    defaults: { kwh: 10, sun: 5, derate: 80, panel: 400, days: 1, dod: 80, area: 2 },
    fields: [
      {
        key: "kwh",
        label: "Daily use (monthly bill kWh ÷ 30)",
        type: "number",
        min: 0.1,
        max: 10000,
        step: 0.1,
        unit: "kWh",
      },
      {
        key: "sun",
        label: "Peak sun hours (India 4–6, UK 2–3)",
        type: "number",
        min: 0.5,
        max: 10,
        step: 0.1,
        unit: "h",
      },
      { key: "derate", label: "System efficiency", type: "number", min: 50, max: 100, unit: "%" },
      { key: "panel", label: "Panel size", type: "number", min: 10, max: 1000, step: 5, unit: "W" },
      { key: "area", label: "Area per panel", type: "number", min: 0.1, max: 5, step: 0.05, unit: "m²" },
      { key: "days", label: "Battery days (0 = grid-tied)", type: "number", min: 0, max: 10, step: 0.5 },
      { key: "dod", label: "Battery usable depth", type: "number", min: 10, max: 100, unit: "%" },
    ],
  },
  async run(_, o) {
    const kwh = num(o.kwh, "Daily use", 0.1, 10000);
    const perKw = num(o.sun, "Sun hours", 0.5, 10) * (num(o.derate, "Efficiency", 50, 100) / 100);
    const kw = kwh / perKw;
    const n = buy((kw * 1000) / num(o.panel, "Panel size", 10, 1000));
    const real = (n * o.panel) / 1000;
    const days = num(o.days, "Battery days", 0, 10);
    return {
      primary: { label: "system size", value: `${kw.toFixed(2)} kW` },
      rows: [
        ["Panels", `${n} × ${o.panel} W = ${real.toFixed(2)} kW`],
        ["Roof area", `${(n * num(o.area, "Area", 0.1, 5)).toFixed(1)} m²`],
        ["Output a month", `${Math.round(real * perKw * 30)} kWh`],
        ...(days
          ? [["Battery", `${((kwh * days) / (num(o.dod, "Depth", 10, 100) / 100)).toFixed(1)} kWh`] as [string, string]]
          : []),
      ],
      note: "Estimate only: shade, panel angle and season change output; a site survey sets the final size.",
    };
  },
  examples: [
    {
      name: "10 kWh a day, 5 sun hours",
      input: null,
      expect: (o) =>
        o.primary.value === "2.50 kW" &&
        row(o, "Panels") === "7 × 400 W = 2.80 kW" &&
        row(o, "Output a month") === "336 kWh" &&
        row(o, "Battery") === "12.5 kWh",
    },
    { name: "grid-tied, no battery", input: null, opts: { days: 0 }, expect: (o) => row(o, "Battery") === undefined },
    { name: "edge: UK sun", input: null, opts: { sun: 2.5 }, expect: (o) => o.primary.value === "5.00 kW" },
    { name: "invalid: 0 sun hours", input: null, opts: { sun: 0 }, error: "Sun hours" },
  ],
});
export default def;
