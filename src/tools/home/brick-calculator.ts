import { ToolError } from "../../core/types";
import { calc, num, buy, row } from "../_lib/calc";

type Opt = {
  l: number;
  h: number;
  wall: string;
  bl: number;
  bh: number;
  bw: number;
  joint: number;
  waste: number;
  openings: number;
};

// Bricks a m² of face = 1 / ((length + joint) × (height + joint)); a one-brick (9 in) wall is two leaves thick.
// Mortar ≈ wall volume − brick volume, × 1.33 for dry volume. Cross-checks: 10 × 3 m half-brick wall, 190 × 90 × 90 mm
// modular bricks, 10 mm joints → 50 a m², 1,500 + 5% = 1,575; one-brick wall → 3,150; UK 215 × 65 mm with 10 mm →
// 59.3 a m².
const def = calc<Opt>({
  id: "brick-calculator",
  name: "Brick Calculator",
  category: "Home & DIY",
  keywords: ["brick calculator", "how many bricks", "bricks per square metre", "brick wall", "mortar", "blockwork"],
  about:
    "How many bricks or blocks a wall needs from its size, the brick and joint size and the wall thickness, with mortar.",
  options: {
    defaults: { l: 10, h: 3, wall: "half", bl: 190, bh: 90, bw: 90, joint: 10, waste: 5, openings: 0 },
    fields: [
      { key: "l", label: "Wall length", type: "number", min: 0.1, max: 10000, step: 0.01, unit: "m" },
      { key: "h", label: "Wall height", type: "number", min: 0.1, max: 100, step: 0.01, unit: "m" },
      { key: "openings", label: "Doors and windows", type: "number", min: 0, max: 100000, step: 0.1, unit: "m²" },
      {
        key: "wall",
        label: "Thickness",
        type: "segmented",
        choices: [
          ["half", "Half brick"],
          ["one", "One brick"],
        ],
      },
      { key: "bl", label: "Brick length", type: "number", min: 20, max: 1000, unit: "mm" },
      { key: "bh", label: "Brick height", type: "number", min: 20, max: 500, unit: "mm" },
      { key: "bw", label: "Brick width", type: "number", min: 20, max: 500, unit: "mm" },
      { key: "joint", label: "Mortar joint", type: "number", min: 0, max: 30, unit: "mm" },
      { key: "waste", label: "Waste", type: "number", min: 0, max: 30, unit: "%" },
    ],
  },
  async run(_, o) {
    if (o.wall !== "half" && o.wall !== "one") throw new ToolError("Pick a thickness.");
    const area = num(o.l, "Length", 0.1, 10000) * num(o.h, "Height", 0.1, 100) - num(o.openings, "Openings", 0, 100000);
    if (area <= 0) throw new ToolError("The openings are bigger than the wall.");
    const j = num(o.joint, "Joint", 0, 30) / 1000;
    const [bl, bh, bw] = [
      num(o.bl, "Brick length", 20, 1000) / 1000,
      num(o.bh, "Brick height", 20, 500) / 1000,
      num(o.bw, "Brick width", 20, 500) / 1000,
    ];
    const perM2 = 1 / ((bl + j) * (bh + j));
    const leaves = o.wall === "one" ? 2 : 1;
    const exact = area * perM2 * leaves;
    const thick = o.wall === "one" ? 2 * bw + j : bw;
    const mortar = Math.max(0, area * thick - exact * bl * bh * bw) * 1.33;
    return {
      primary: {
        label: "bricks",
        value: buy(exact * (1 + num(o.waste, "Waste", 0, 30) / 100)).toLocaleString("en-US"),
      },
      rows: [
        ["Per m² of face", perM2.toFixed(1)],
        ["Without waste", Math.round(exact).toLocaleString("en-US")],
        ["Mortar (dry volume)", `${mortar.toFixed(2)} m³`],
      ],
      note: "Order bricks from one batch; keep 5–10% extra for cuts and breakage.",
    };
  },
  examples: [
    {
      name: "10 × 3 m half-brick wall",
      input: null,
      expect: (o) => o.primary.value === "1,575" && row(o, "Per m² of face") === "50.0",
    },
    { name: "one-brick wall", input: null, opts: { wall: "one" }, expect: (o) => o.primary.value === "3,150" },
    {
      name: "edge: UK bricks",
      input: null,
      opts: { bl: 215, bh: 65, bw: 102.5 },
      expect: (o) => row(o, "Per m² of face") === "59.3",
    },
    { name: "invalid: openings too big", input: null, opts: { openings: 100 }, error: "bigger than the wall" },
  ],
});
export default def;
