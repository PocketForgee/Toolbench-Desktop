import { calc, num, buy, row } from "../_lib/calc";

type Opt = { l: number; w: number; tl: number; tw: number; gap: number; waste: number; box: number };

// Tiles = area ÷ ((tile length + joint) × (tile width + joint)) × (1 + waste), rounded up. Cross-checks: 3 × 4 m floor,
// 60 × 60 cm tiles, 2 mm joints, 10% waste → 36.4 → 37 tiles, 10 boxes of 4; 30 × 30 cm with no joint and no waste on
// 0.9 m² → 10; diagonal layouts usually need 15% waste.
const def = calc<Opt>({
  id: "tile-calculator",
  name: "Tile Calculator",
  category: "Home & DIY",
  keywords: ["tile calculator", "how many tiles", "floor tiles", "wall tiles", "grout gap", "tiles per box"],
  about:
    "How many tiles and boxes cover a floor or wall, with the grout joint and a waste allowance for cuts and breakage.",
  options: {
    defaults: { l: 3, w: 4, tl: 60, tw: 60, gap: 2, waste: 10, box: 4 },
    fields: [
      { key: "l", label: "Area length", type: "number", min: 0.1, max: 1000, step: 0.01, unit: "m" },
      { key: "w", label: "Area width", type: "number", min: 0.1, max: 1000, step: 0.01, unit: "m" },
      { key: "tl", label: "Tile length", type: "number", min: 1, max: 300, step: 0.5, unit: "cm" },
      { key: "tw", label: "Tile width", type: "number", min: 1, max: 300, step: 0.5, unit: "cm" },
      { key: "gap", label: "Grout joint", type: "number", min: 0, max: 20, step: 0.5, unit: "mm" },
      { key: "waste", label: "Waste", type: "number", min: 0, max: 50, unit: "%" },
      { key: "box", label: "Tiles per box", type: "number", min: 1, max: 500, step: 1 },
    ],
  },
  async run(_, o) {
    const area = num(o.l, "Length", 0.1, 1000) * num(o.w, "Width", 0.1, 1000);
    const g = num(o.gap, "Joint", 0, 20) / 10;
    const one = ((num(o.tl, "Tile length", 1, 300) + g) * (num(o.tw, "Tile width", 1, 300) + g)) / 10000;
    const exact = area / one;
    const tiles = buy(exact * (1 + num(o.waste, "Waste", 0, 50) / 100));
    return {
      primary: { label: "tiles", value: String(tiles) },
      rows: [
        ["Boxes", String(buy(tiles / num(o.box, "Tiles per box", 1, 500)))],
        ["Area", `${area.toFixed(2)} m²`],
        ["Without waste", exact.toFixed(1)],
      ],
      note: "Use 15% waste for diagonal layouts or many cuts; buy from one batch so the shade matches.",
    };
  },
  examples: [
    {
      name: "3 × 4 m, 60 × 60 cm, 2 mm, 10%",
      input: null,
      expect: (o) => o.primary.value === "37" && row(o, "Boxes") === "10" && row(o, "Without waste") === "33.1",
    },
    {
      name: "30 × 30 cm on 0.9 m², no joint, no waste",
      input: null,
      opts: { l: 0.9, w: 1, tl: 30, tw: 30, gap: 0, waste: 0 },
      expect: (o) => o.primary.value === "10",
    },
    {
      name: "edge: rectangular tiles",
      input: null,
      opts: { tl: 120, tw: 60, waste: 0, gap: 0 },
      expect: (o) => o.primary.value === "17",
    },
    { name: "invalid: no tile size", input: null, opts: { tl: 0 }, error: "Tile length" },
  ],
});
export default def;
