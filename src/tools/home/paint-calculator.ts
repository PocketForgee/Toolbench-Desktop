import { calc, num, buy, row } from "../_lib/calc";

type Opt = {
  unit: string;
  l: number;
  w: number;
  h: number;
  doors: number;
  windows: number;
  coats: number;
  cover: number;
  can: number;
  ceiling: boolean;
};

// Walls = perimeter × height − doors (1.8 m² / 21 sq ft each) − windows (1.5 m² / 15 sq ft each); × coats ÷ coverage.
// Coverage: about 10 m² a litre (emulsion) or 350 sq ft a US gallon (manufacturers' labels). Cross-checks: room
// 4 × 3 m, 2.5 m high, 1 door, 1 window → 31.7 m², 2 coats → 6.34 L → two 4 L cans; 12 × 10 ft, 8 ft high, 1 door,
// 2 windows → 301 sq ft, 2 coats → 1.72 gal.
const def = calc<Opt>({
  id: "paint-calculator",
  name: "Paint Calculator",
  category: "Home & DIY",
  keywords: [
    "paint calculator",
    "how much paint",
    "litres of paint",
    "gallons of paint",
    "wall paint",
    "room painting",
  ],
  about:
    "How much paint a room needs: wall area less doors and windows, the ceiling if you like, times coats, in litres or gallons and cans.",
  options: {
    defaults: { unit: "m", l: 4, w: 3, h: 2.5, doors: 1, windows: 1, coats: 2, cover: 10, can: 4, ceiling: false },
    fields: [
      {
        key: "unit",
        label: "Units",
        type: "segmented",
        choices: [
          ["m", "metres, litres"],
          ["ft", "feet, US gallons"],
        ],
      },
      { key: "l", label: "Room length", type: "number", min: 0.1, max: 1000, step: 0.1 },
      { key: "w", label: "Room width", type: "number", min: 0.1, max: 1000, step: 0.1 },
      { key: "h", label: "Wall height", type: "number", min: 0.1, max: 100, step: 0.1 },
      { key: "doors", label: "Doors", type: "number", min: 0, max: 50, step: 1 },
      { key: "windows", label: "Windows", type: "number", min: 0, max: 100, step: 1 },
      { key: "coats", label: "Coats", type: "number", min: 1, max: 5, step: 1 },
      { key: "cover", label: "Coverage (per litre or gallon, from the tin)", type: "number", min: 1, max: 1000 },
      { key: "can", label: "Can size (litres or gallons)", type: "number", min: 0.1, max: 100, step: 0.1 },
      { key: "ceiling", label: "Paint the ceiling too", type: "toggle" },
    ],
  },
  async run(_, o) {
    const ft = o.unit === "ft";
    const [L, W, H] = [num(o.l, "Length", 0.1, 1000), num(o.w, "Width", 0.1, 1000), num(o.h, "Height", 0.1, 100)];
    const openings =
      num(o.doors, "Doors", 0, 50) * (ft ? 21 : 1.8) + num(o.windows, "Windows", 0, 100) * (ft ? 15 : 1.5);
    const walls = Math.max(0, 2 * (L + W) * H - openings);
    const area = walls + (o.ceiling === true ? L * W : 0);
    const paint = (area * num(o.coats, "Coats", 1, 5)) / num(o.cover, "Coverage", 1, 1000);
    const u = ft ? ["sq ft", "gal"] : ["m²", "L"];
    return {
      primary: { label: `${u[1]} of paint`, value: paint.toFixed(2) },
      rows: [
        ["Area to paint", `${area.toFixed(1)} ${u[0]}`],
        ["Cans", `${buy(paint / num(o.can, "Can size", 0.1, 100))} × ${o.can} ${u[1]}`],
      ],
      note: "Add 10% for rough or porous walls and a first coat over a dark colour.",
    };
  },
  examples: [
    {
      name: "4 × 3 m room, 2 coats",
      input: null,
      expect: (o) =>
        o.primary.value === "6.34" && row(o, "Area to paint") === "31.7 m²" && row(o, "Cans") === "2 × 4 L",
    },
    {
      name: "12 × 10 ft room",
      input: null,
      opts: { unit: "ft", l: 12, w: 10, h: 8, windows: 2, cover: 350, can: 1 },
      expect: (o) => row(o, "Area to paint") === "301.0 sq ft" && o.primary.value === "1.72",
    },
    {
      name: "edge: with the ceiling",
      input: null,
      opts: { ceiling: true, coats: 1 },
      expect: (o) => row(o, "Area to paint") === "43.7 m²",
    },
    { name: "invalid: 0 coats", input: null, opts: { coats: 0 }, error: "Coats" },
  ],
});
export default def;
