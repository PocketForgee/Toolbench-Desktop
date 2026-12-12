import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { unit: string; area: number; climate: string; sun: string; people: number; kitchen: boolean };

/** ENERGY STAR room AC sizing chart: [up to sq ft, BTU/h]. */
const STAR: [number, number][] = [
  [150, 5000],
  [250, 6000],
  [300, 7000],
  [350, 8000],
  [400, 9000],
  [450, 10000],
  [550, 12000],
  [700, 14000],
  [1000, 18000],
  [1200, 21000],
  [1400, 23000],
  [1500, 24000],
  [2000, 30000],
  [2500, 34000],
];
const IN_TONS = [0.75, 1, 1.5, 2, 2.5, 3];

// Temperate: ENERGY STAR chart; shade −10%, very sunny +10%, +600 BTU for each person over 2, +4,000 for a kitchen.
// Hot (India, Gulf): Indian makers' guide of about 1 ton (12,000 BTU/h) per 120 sq ft with a 10 ft ceiling, same
// adjustments. 1 ton of refrigeration = 12,000 BTU/h = 3.517 kW. Cross-checks: 300 sq ft temperate → 7,000 BTU;
// 150 sq ft hot → 15,000 BTU = 1.25 t → 1.5 ton; 20 m² = 215.3 sq ft.
const def = calc<Opt>({
  id: "ac-size-btu-ton-calculator",
  name: "AC Size (BTU / Ton) Calculator",
  category: "Home & DIY",
  keywords: ["ac size", "btu calculator", "ac tonnage", "what size air conditioner", "1.5 ton ac", "room ac"],
  about:
    "What size air conditioner a room needs, in BTU/h, tons and kW: the ENERGY STAR chart for mild climates or the 1 ton per 120 sq ft guide for hot ones, adjusted for sun, people and a kitchen.",
  options: {
    defaults: { unit: "sqft", area: 150, climate: "hot", sun: "normal", people: 2, kitchen: false },
    fields: [
      {
        key: "unit",
        label: "Area in",
        type: "segmented",
        choices: [
          ["sqft", "sq ft"],
          ["m2", "m²"],
        ],
      },
      { key: "area", label: "Room area", type: "number", min: 10, max: 50000 },
      {
        key: "climate",
        label: "Climate",
        type: "segmented",
        choices: [
          ["hot", "Hot (India, Gulf)"],
          ["mild", "Mild (ENERGY STAR)"],
        ],
      },
      {
        key: "sun",
        label: "Room",
        type: "segmented",
        choices: [
          ["shade", "Shaded"],
          ["normal", "Normal"],
          ["sunny", "Very sunny or top floor"],
        ],
      },
      { key: "people", label: "People usually in it", type: "number", min: 1, max: 50, step: 1 },
      { key: "kitchen", label: "It's a kitchen", type: "toggle" },
    ],
  },
  async run(_, o) {
    const sqft = num(o.area, "Area", 10, 50000) * (o.unit === "m2" ? 10.7639104167 : 1);
    if (o.climate !== "hot" && o.climate !== "mild") throw new ToolError("Pick a climate.");
    let btu: number;
    if (o.climate === "hot") btu = sqft * 100;
    else {
      const hit = STAR.find(([max]) => sqft <= max);
      btu = hit ? hit[1] : (sqft / 2500) * 34000;
    }
    btu *= o.sun === "shade" ? 0.9 : o.sun === "sunny" ? 1.1 : 1;
    btu += Math.max(0, num(o.people, "People", 1, 50) - 2) * 600 + (o.kitchen === true ? 4000 : 0);
    const tons = btu / 12000;
    const pick = IN_TONS.find((t) => t >= tons - 1e-9);
    return {
      primary: { label: "BTU/h", value: Math.round(btu).toLocaleString("en-US") },
      rows: [
        ["Tons", tons.toFixed(2)],
        ["Suggested size", pick ? `${pick} ton` : `${Math.ceil(tons)} tons (split across units)`],
        ["Cooling power", `${((btu * 0.29307107) / 1000).toFixed(2)} kW`],
        ["Room", `${Math.round(sqft)} sq ft (${(sqft / 10.7639104167).toFixed(1)} m²)`],
      ],
      note: "A rule of thumb, not a heat-load survey: high ceilings, poor insulation and big west windows need more.",
    };
  },
  examples: [
    {
      name: "300 sq ft, mild climate",
      input: null,
      opts: { climate: "mild", area: 300 },
      expect: (o) => o.primary.value === "7,000",
    },
    {
      name: "150 sq ft, hot climate",
      input: null,
      expect: (o) => o.primary.value === "15,000" && row(o, "Suggested size") === "1.5 ton",
    },
    {
      name: "edge: square metres",
      input: null,
      opts: { unit: "m2", area: 20 },
      expect: (o) => row(o, "Room") === "215 sq ft (20.0 m²)",
    },
    { name: "invalid: 5 sq ft", input: null, opts: { area: 5 }, error: "Area" },
  ],
});
export default def;
