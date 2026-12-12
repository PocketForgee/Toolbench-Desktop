import { calc, num, buy, row } from "../_lib/calc";

type Opt = { unit: string; l: number; w: number; d: number; density: number; bag: number };

// Volume = area × depth. Weight at the material's bulk density (gravel about 1.6 t/m³, mulch about 0.4). Bags by
// volume (US mulch bags 2 cu ft). Cross-checks: 10 × 10 ft, 3 in deep → 25 cu ft, 0.93 cu yd, 13 bags of 2 cu ft;
// 5 × 2 m × 5 cm → 0.5 m³, 0.80 t of gravel.
const def = calc<Opt>({
  id: "gravel-and-mulch-calculator",
  name: "Gravel & Mulch Calculator",
  category: "Home & DIY",
  keywords: [
    "gravel calculator",
    "mulch calculator",
    "cubic yards of mulch",
    "tonnes of gravel",
    "topsoil",
    "landscaping",
  ],
  about: "How much gravel, mulch, sand or topsoil covers an area at a depth: volume, weight and bags.",
  options: {
    defaults: { unit: "m", l: 5, w: 2, d: 5, density: 1.6, bag: 2 },
    fields: [
      {
        key: "unit",
        label: "Units",
        type: "segmented",
        choices: [
          ["m", "m and cm"],
          ["ft", "ft and in"],
        ],
      },
      { key: "l", label: "Length", type: "number", min: 0.01, max: 100000, step: 0.01 },
      { key: "w", label: "Width", type: "number", min: 0.01, max: 100000, step: 0.01 },
      { key: "d", label: "Depth (cm or in)", type: "number", min: 0.1, max: 500, step: 0.1 },
      {
        key: "density",
        label: "Density (gravel 1.6, sand 1.6, soil 1.3, mulch 0.4)",
        type: "number",
        min: 0.1,
        max: 5,
        step: 0.05,
        unit: "t/m³",
      },
      { key: "bag", label: "Bag size", type: "number", min: 0.1, max: 100, step: 0.1, unit: "cu ft" },
    ],
  },
  async run(_, o) {
    const ft = o.unit === "ft";
    const v =
      num(o.l, "Length", 0.01, 100000) *
      num(o.w, "Width", 0.01, 100000) *
      (num(o.d, "Depth", 0.1, 500) / (ft ? 12 : 100));
    const m3 = ft ? v * 0.028316846592 : v;
    const cuft = m3 / 0.028316846592;
    const t = m3 * num(o.density, "Density", 0.1, 5);
    return {
      primary: { label: ft ? "cubic yards" : "m³", value: ft ? (cuft / 27).toFixed(2) : m3.toFixed(2) },
      rows: [
        [ft ? "Cubic feet" : "Cubic yards", ft ? cuft.toFixed(1) : (cuft / 27).toFixed(2)],
        ["Weight", `${t.toFixed(2)} t (${(t / 0.90718474).toFixed(2)} US tons)`],
        [`Bags of ${o.bag} cu ft`, String(buy(cuft / num(o.bag, "Bag size", 0.1, 100)))],
      ],
      note: "Gravel paths are usually 5–8 cm (2–3 in) deep, mulch beds 5–10 cm.",
    };
  },
  examples: [
    {
      name: "10 × 10 ft, 3 in",
      input: null,
      opts: { unit: "ft", l: 10, w: 10, d: 3 },
      expect: (o) => o.primary.value === "0.93" && row(o, "Bags of 2 cu ft") === "13",
    },
    {
      name: "5 × 2 m, 5 cm of gravel",
      input: null,
      expect: (o) => o.primary.value === "0.50" && row(o, "Weight")!.startsWith("0.80 t"),
    },
    {
      name: "edge: mulch weight",
      input: null,
      opts: { density: 0.4 },
      expect: (o) => row(o, "Weight")!.startsWith("0.20 t"),
    },
    { name: "invalid: 0 depth", input: null, opts: { d: 0 }, error: "Depth" },
  ],
});
export default def;
