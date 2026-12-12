import { ToolError } from "../../core/types";
import { calc, num, buy, row } from "../_lib/calc";

type Opt = { perim: number; h: number; openings: number; rw: number; rl: number; repeat: number };

// Strips needed = (perimeter − width of doors and windows) ÷ roll width, rounded up. Strips per roll = roll length ÷
// (wall height + pattern repeat + 10 cm trim), rounded down. Rolls = strips ÷ strips per roll, rounded up. Standard
// European roll 0.53 × 10.05 m. Cross-checks: 14 m of wall, 2.5 m high → 27 strips, 3 a roll → 9 rolls;
// a 90 cm repeat → 2 strips a roll → 14 rolls.
const def = calc<Opt>({
  id: "wallpaper-calculator",
  name: "Wallpaper Calculator",
  category: "Home & DIY",
  keywords: [
    "wallpaper calculator",
    "how many rolls",
    "wallpaper rolls",
    "pattern repeat",
    "wall covering",
    "drops per roll",
  ],
  about:
    "How many rolls of wallpaper you need from the wall length and height, roll size and pattern repeat, counted in full-height strips.",
  options: {
    defaults: { perim: 14, h: 2.5, openings: 0, rw: 0.53, rl: 10.05, repeat: 0 },
    fields: [
      { key: "perim", label: "Total wall length", type: "number", min: 0.1, max: 1000, step: 0.01, unit: "m" },
      { key: "h", label: "Wall height", type: "number", min: 0.1, max: 20, step: 0.01, unit: "m" },
      {
        key: "openings",
        label: "Width of doors and windows",
        type: "number",
        min: 0,
        max: 1000,
        step: 0.01,
        unit: "m",
      },
      { key: "rw", label: "Roll width", type: "number", min: 0.1, max: 5, step: 0.01, unit: "m" },
      { key: "rl", label: "Roll length", type: "number", min: 0.5, max: 100, step: 0.01, unit: "m" },
      { key: "repeat", label: "Pattern repeat", type: "number", min: 0, max: 200, step: 1, unit: "cm" },
    ],
  },
  async run(_, o) {
    const drop = num(o.h, "Height", 0.1, 20) + num(o.repeat, "Repeat", 0, 200) / 100 + 0.1;
    const perRoll = Math.floor(num(o.rl, "Roll length", 0.5, 100) / drop + 1e-9);
    if (perRoll < 1) throw new ToolError("One roll is shorter than a full-height strip.");
    const width = Math.max(0, num(o.perim, "Wall length", 0.1, 1000) - num(o.openings, "Openings", 0, 1000));
    const strips = buy(width / num(o.rw, "Roll width", 0.1, 5));
    return {
      primary: { label: "rolls", value: String(buy(strips / perRoll)) },
      rows: [
        ["Strips", String(strips)],
        ["Strips per roll", String(perRoll)],
        ["Strip length", `${drop.toFixed(2)} m`],
      ],
      note: "Buy one extra roll from the same batch number for repairs and mistakes.",
    };
  },
  examples: [
    {
      name: "14 m of wall, 2.5 m high",
      input: null,
      expect: (o) => o.primary.value === "9" && row(o, "Strips") === "27",
    },
    {
      name: "with a 90 cm repeat",
      input: null,
      opts: { repeat: 90 },
      expect: (o) => o.primary.value === "14" && row(o, "Strips per roll") === "2",
    },
    {
      name: "edge: openings reduce strips",
      input: null,
      opts: { openings: 1.8 },
      expect: (o) => row(o, "Strips") === "24",
    },
    { name: "invalid: wall taller than a roll", input: null, opts: { h: 12 }, error: "shorter than" },
  ],
});
export default def;
