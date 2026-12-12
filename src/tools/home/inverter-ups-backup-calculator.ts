import { calc, num, row } from "../_lib/calc";

type Opt = { ah: number; v: number; n: number; load: number; dod: number; eff: number; pf: number };

// Backup hours = Ah × V × batteries × depth of discharge × inverter efficiency ÷ load (W). Inverter rating = load ÷
// power factor (VA), with 25% headroom. Cross-checks: one 150 Ah 12 V battery, 300 W, 80% DoD, 80% efficiency →
// 3.84 h; 2 batteries → 7.68 h; 300 W at 0.8 PF → 375 VA, suggest 469 VA.
const def = calc<Opt>({
  id: "inverter-ups-backup-calculator",
  name: "Inverter / UPS Backup Calculator",
  category: "Home & DIY",
  keywords: [
    "inverter backup",
    "ups backup time",
    "battery backup calculator",
    "inverter battery",
    "how long will inverter run",
    "va rating",
  ],
  about: "How long an inverter or UPS runs your load on its batteries, and the VA rating it needs.",
  options: {
    defaults: { ah: 150, v: 12, n: 1, load: 300, dod: 80, eff: 80, pf: 0.8 },
    fields: [
      { key: "ah", label: "Battery capacity", type: "number", min: 1, max: 10000, unit: "Ah" },
      { key: "v", label: "Battery voltage", type: "number", min: 1, max: 1000, unit: "V" },
      { key: "n", label: "Batteries", type: "number", min: 1, max: 100, step: 1 },
      { key: "load", label: "Load", type: "number", min: 1, max: 1e6, unit: "W" },
      { key: "dod", label: "Usable depth (lead-acid 50–80, lithium 90)", type: "number", min: 10, max: 100, unit: "%" },
      { key: "eff", label: "Inverter efficiency", type: "number", min: 50, max: 100, unit: "%" },
      { key: "pf", label: "Power factor", type: "number", min: 0.5, max: 1, step: 0.05 },
    ],
  },
  async run(_, o) {
    const wh = num(o.ah, "Capacity", 1, 10000) * num(o.v, "Voltage", 1, 1000) * num(o.n, "Batteries", 1, 100);
    const load = num(o.load, "Load", 1, 1e6);
    const h = (wh * (num(o.dod, "Depth", 10, 100) / 100) * (num(o.eff, "Efficiency", 50, 100) / 100)) / load;
    const va = load / num(o.pf, "Power factor", 0.5, 1);
    return {
      primary: { label: "backup", value: `${Math.floor(h)} h ${Math.round((h % 1) * 60)} min` },
      rows: [
        ["Hours", h.toFixed(2)],
        ["Battery energy", `${(wh / 1000).toFixed(2)} kWh`],
        ["Inverter needs", `${Math.round(va)} VA (choose ${Math.round(va * 1.25)} VA or more)`],
      ],
      note: "Lead-acid batteries give less at high loads (Peukert effect); keep them above 50% to make them last.",
    };
  },
  examples: [
    {
      name: "150 Ah 12 V, 300 W",
      input: null,
      expect: (o) => row(o, "Hours") === "3.84" && o.primary.value === "3 h 50 min",
    },
    { name: "two batteries", input: null, opts: { n: 2 }, expect: (o) => row(o, "Hours") === "7.68" },
    {
      name: "edge: VA sizing",
      input: null,
      expect: (o) => row(o, "Inverter needs") === "375 VA (choose 469 VA or more)",
    },
    { name: "invalid: 0 W load", input: null, opts: { load: 0 }, error: "Load" },
  ],
});
export default def;
