import { fmtFixed } from "../../core/format";
import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { rooms: string; unit: string; waste: number };

const FT2 = 0.09290304; // m² per ft²

/** "Bedroom 3.5 x 4" or "Hall 12×10.5 ft" → name and sides; the name may be left out. */
export function parseRooms(text: string) {
  const out: { name: string; a: number; b: number }[] = [];
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length > 200) throw new ToolError("Up to 200 rooms.");
  for (const [i, l] of lines.entries()) {
    const m = /^(.*?)[\s:,-]*(\d+(?:[.,]\d+)?)\s*[x×*by]+\s*(\d+(?:[.,]\d+)?)\s*(m|ft|feet)?$/i.exec(l);
    if (!m) throw new ToolError(`Line ${i + 1}: write a room as name, length × width (like "Bedroom 3.5 x 4").`);
    const [a, b] = [Number(m[2]!.replace(",", ".")), Number(m[3]!.replace(",", "."))];
    if (!(a > 0 && b > 0 && a < 1e4 && b < 1e4)) throw new ToolError(`Line ${i + 1}: sides must be above 0.`);
    out.push({ name: m[1]!.trim() || `Room ${i + 1}`, a, b });
  }
  if (!out.length) throw new ToolError("Enter one room a line: name, length × width.");
  return out;
}

// Each room is a rectangle; split an L-shaped room into two lines. Cross-check: 3.5 × 4 m + 3 × 3 m = 23 m²
// = 247.57 ft²; with 10% waste, 25.3 m² of flooring.
const def = calc<Opt>({
  id: "room-area-planner",
  name: "Room Area Planner",
  category: "Home & DIY",
  keywords: [
    "room area",
    "floor area calculator",
    "carpet area",
    "square feet of house",
    "square metres rooms",
    "flooring area",
  ],
  about:
    "List rooms with their length and width to get each room's area and the total in square metres and square feet, plus flooring to buy with a waste allowance.",
  options: {
    defaults: { rooms: "Bedroom 3.5 x 4\nKitchen 3 x 3", unit: "m", waste: 10 },
    fields: [
      { key: "rooms", label: "One room a line: name, length × width", type: "text", multiline: true },
      {
        key: "unit",
        label: "Sizes in",
        type: "segmented",
        choices: [
          ["m", "Metres"],
          ["ft", "Feet"],
        ],
      },
      { key: "waste", label: "Flooring waste", type: "number", min: 0, max: 50, step: 1, unit: "%" },
    ],
  },
  async run(_, o) {
    const rooms = parseRooms(String(o.rooms ?? ""));
    const waste = num(o.waste ?? 0, "Waste", 0, 50);
    const ft = o.unit === "ft";
    const m2 = (r: { a: number; b: number }) => r.a * r.b * (ft ? FT2 : 1);
    const total = rooms.reduce((s, r) => s + m2(r), 0);
    const buy = total * (1 + waste / 100);
    return {
      primary: { label: "m² in all", value: fmtFixed(total) },
      rows: [
        ["Square feet", fmtFixed(total / FT2)],
        [`Flooring with ${waste}% waste`, `${fmtFixed(buy)} m² · ${fmtFixed(buy / FT2)} ft²`],
      ],
      table: {
        caption: "Each room",
        head: ["Room", "Size", "m²", "ft²"],
        rows: rooms.map((r) => [r.name, `${r.a} × ${r.b} ${ft ? "ft" : "m"}`, fmtFixed(m2(r)), fmtFixed(m2(r) / FT2)]),
      },
      note: "Inside wall to inside wall. Split an L-shaped room into two rectangles, one a line.",
    };
  },
  examples: [
    {
      name: "a bedroom and a kitchen",
      input: null,
      expect: (o) =>
        o.primary.value === "23.00" &&
        row(o, "Square feet") === "247.57" &&
        row(o, "Flooring with 10% waste") === "25.30 m² · 272.33 ft²",
    },
    {
      name: "sizes in feet",
      input: null,
      opts: { rooms: "Hall 12×10 ft", unit: "ft", waste: 0 },
      expect: (o) => row(o, "Square feet") === "120.00" && o.primary.value === "11.15",
    },
    {
      name: "edge: no names",
      input: null,
      opts: { rooms: "4 x 5\n2 by 2", waste: 0 },
      expect: (o) => o.primary.value === "24.00" && o.table!.rows[1]![0] === "Room 2",
    },
    { name: "invalid: a line without sizes", input: null, opts: { rooms: "Bedroom big" }, error: "Line 1" },
  ],
});
export default def;
