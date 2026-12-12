import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { shape: string; l: number; w: number; h: number; d: number; fill: number };

/** Area of a circle of radius r filled to depth h (circular segment). */
export const segment = (r: number, h: number) =>
  h <= 0 ? 0 : h >= 2 * r ? Math.PI * r * r : r * r * Math.acos((r - h) / r) - (r - h) * Math.sqrt(2 * r * h - h * h);

// Rectangular L × W × H; upright cylinder π r² H; lying cylinder: segment area × length. 1 m³ = 1,000 L = 264.17 US
// gal = 219.97 UK gal. Cross-checks: 1 × 1 × 1 m → 1,000 L; upright 1 m across, 1.2 m high → 942.48 L; lying 1 m
// across, 2 m long, filled to 0.5 m → 785.40 L (half), to 0.25 m → 307.09 L.
const def = calc<Opt>({
  id: "water-tank-volume",
  name: "Water Tank Volume",
  category: "Home & DIY",
  keywords: [
    "water tank volume",
    "tank capacity",
    "litres in tank",
    "cylinder volume",
    "overhead tank",
    "sump capacity",
  ],
  about:
    "How much a rectangular, upright round or lying round tank holds, and how much is in it at a given water level, in litres and gallons.",
  options: {
    defaults: { shape: "box", l: 1, w: 1, h: 1, d: 1, fill: 0 },
    fields: [
      {
        key: "shape",
        label: "Tank",
        type: "segmented",
        choices: [
          ["box", "Rectangular"],
          ["up", "Round, standing"],
          ["lying", "Round, lying"],
        ],
      },
      {
        key: "l",
        label: "Length (lying tank: length)",
        type: "number",
        min: 0.01,
        max: 1000,
        step: 0.01,
        unit: "m",
        when: (o) => o.shape !== "up",
      },
      {
        key: "w",
        label: "Width",
        type: "number",
        min: 0.01,
        max: 1000,
        step: 0.01,
        unit: "m",
        when: (o) => o.shape === "box",
      },
      {
        key: "d",
        label: "Diameter",
        type: "number",
        min: 0.01,
        max: 1000,
        step: 0.01,
        unit: "m",
        when: (o) => o.shape !== "box",
      },
      {
        key: "h",
        label: "Height",
        type: "number",
        min: 0.01,
        max: 1000,
        step: 0.01,
        unit: "m",
        when: (o) => o.shape !== "lying",
      },
      { key: "fill", label: "Water level (0 = full)", type: "number", min: 0, max: 1000, step: 0.01, unit: "m" },
    ],
  },
  async run(_, o) {
    let full: number;
    let now: number;
    const fill = num(o.fill, "Water level", 0, 1000);
    if (o.shape === "box" || o.shape === "up") {
      const h = num(o.h, "Height", 0.01, 1000);
      const base =
        o.shape === "box"
          ? num(o.l, "Length", 0.01, 1000) * num(o.w, "Width", 0.01, 1000)
          : Math.PI * (num(o.d, "Diameter", 0.01, 1000) / 2) ** 2;
      full = base * h;
      now = base * (fill ? Math.min(fill, h) : h);
    } else if (o.shape === "lying") {
      const r = num(o.d, "Diameter", 0.01, 1000) / 2;
      const L = num(o.l, "Length", 0.01, 1000);
      full = Math.PI * r * r * L;
      now = fill ? segment(r, Math.min(fill, 2 * r)) * L : full;
    } else throw new ToolError("Pick a tank shape.");
    const lit = now * 1000;
    return {
      primary: {
        label: fill ? "litres at this level" : "litres",
        value: lit.toLocaleString("en-US", { maximumFractionDigits: 2, minimumFractionDigits: 2 }),
      },
      rows: [
        ["US gallons", (lit / 3.785411784).toFixed(1)],
        ["UK gallons", (lit / 4.54609).toFixed(1)],
        ["Full tank", `${(full * 1000).toFixed(2)} L`],
        ["Full", `${((now / full) * 100).toFixed(1)}%`],
      ],
    };
  },
  examples: [
    {
      name: "1 × 1 × 1 m",
      input: null,
      expect: (o) => o.primary.value === "1,000.00" && row(o, "US gallons") === "264.2",
    },
    {
      name: "standing, 1 m across, 1.2 m high",
      input: null,
      opts: { shape: "up", h: 1.2 },
      expect: (o) => o.primary.value === "942.48",
    },
    {
      name: "lying, half full",
      input: null,
      opts: { shape: "lying", l: 2, fill: 0.5 },
      expect: (o) => o.primary.value === "785.40" && row(o, "Full") === "50.0%",
    },
    {
      name: "edge: lying, a quarter deep",
      input: null,
      opts: { shape: "lying", l: 2, fill: 0.25 },
      expect: (o) => o.primary.value === "307.09",
    },
    { name: "invalid: no height", input: null, opts: { h: 0 }, error: "Height" },
  ],
});
export default def;
