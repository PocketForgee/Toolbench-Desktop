import { calc, num, buy, row } from "../_lib/calc";
import { money } from "../_lib/money";

type Opt = { l: number; w: number; waste: number; perBox: number; price: number };

// Boxes = area × (1 + waste) ÷ coverage per box, rounded up; cost on the boxes bought. Cross-checks: 5 × 4 m, 10%
// waste, 2.2 m² a box → 22 m² → 10 boxes; at 1,200 a m² → 26,400 for the 22 m² bought; no waste → 9.09 → 10 boxes.
const def = calc<Opt>({
  id: "flooring-calculator",
  name: "Flooring Calculator",
  category: "Home & DIY",
  keywords: ["flooring calculator", "laminate", "vinyl plank", "hardwood floor", "boxes of flooring", "floor area"],
  about: "How many boxes of laminate, vinyl or wood flooring a room needs with a waste allowance, and what it costs.",
  options: {
    defaults: { l: 5, w: 4, waste: 10, perBox: 2.2, price: 1200 },
    fields: [
      { key: "l", label: "Room length", type: "number", min: 0.1, max: 1000, step: 0.01, unit: "m" },
      { key: "w", label: "Room width", type: "number", min: 0.1, max: 1000, step: 0.01, unit: "m" },
      { key: "waste", label: "Waste", type: "number", min: 0, max: 50, unit: "%" },
      { key: "perBox", label: "Coverage per box", type: "number", min: 0.1, max: 100, step: 0.01, unit: "m²" },
      { key: "price", label: "Price per m² (0 = skip)", type: "number", min: 0, max: 1e7 },
    ],
  },
  async run(_, o) {
    const area = num(o.l, "Length", 0.1, 1000) * num(o.w, "Width", 0.1, 1000);
    const need = area * (1 + num(o.waste, "Waste", 0, 50) / 100);
    const per = num(o.perBox, "Coverage per box", 0.1, 100);
    const boxes = buy(need / per);
    const price = num(o.price, "Price", 0, 1e7);
    return {
      primary: { label: "boxes", value: String(boxes) },
      rows: [
        ["Floor area", `${area.toFixed(2)} m²`],
        ["With waste", `${need.toFixed(2)} m²`],
        ["You buy", `${(boxes * per).toFixed(2)} m²`],
        ...(price ? [["Cost", money(boxes * per * price)] as [string, string]] : []),
      ],
      note: "Lay planks across the longest wall; leave a 10 mm expansion gap at the edges.",
    };
  },
  examples: [
    {
      name: "5 × 4 m, 10% waste, 2.2 m² boxes",
      input: null,
      expect: (o) => o.primary.value === "10" && row(o, "Cost") === "26,400.00",
    },
    {
      name: "no waste",
      input: null,
      opts: { waste: 0 },
      expect: (o) => o.primary.value === "10" && row(o, "With waste") === "20.00 m²",
    },
    { name: "edge: exact fit", input: null, opts: { l: 2.2, w: 1, waste: 0 }, expect: (o) => o.primary.value === "1" },
    { name: "invalid: no coverage", input: null, opts: { perBox: 0 }, error: "Coverage per box" },
  ],
});
export default def;
