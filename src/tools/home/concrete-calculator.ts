import { ToolError } from "../../core/types";
import { calc, num, buy, row } from "../_lib/calc";

type Opt = {
  shape: string;
  unit: string;
  l: number;
  w: number;
  d: number;
  dia: number;
  n: number;
  waste: number;
  mix: string;
};

const BAGS_US: [string, number][] = [
  ["80 lb bag", 0.6],
  ["60 lb bag", 0.45],
  ["40 lb bag", 0.3],
]; // Quikrete yields, cu ft
const MIX: Record<string, [string, number, number, number]> = {
  m20: ["M20 (1 : 1.5 : 3)", 1, 1.5, 3],
  m15: ["M15 (1 : 2 : 4)", 1, 2, 4],
  m10: ["M10 (1 : 3 : 6)", 1, 3, 6],
};

// Volume: slab L × W × depth; columns π r² h × count. US bag yields per Quikrete (80 lb → 0.60 cu ft). Site mix
// (IS 456 nominal mixes): dry volume = wet × 1.54; cement = dry × 1 / (sum of parts), at 1,440 kg/m³ in 50 kg bags.
// Cross-checks: 10 × 10 ft slab 4 in deep → 33.33 cu ft, 1.23 cu yd, 56 bags of 80 lb; 3 × 3 m × 10 cm → 0.9 m³,
// M20 → 363 kg cement = 8 bags, 0.378 m³ sand, 0.756 m³ aggregate.
const def = calc<Opt>({
  id: "concrete-calculator",
  name: "Concrete Calculator",
  category: "Home & DIY",
  keywords: ["concrete calculator", "cubic yards", "concrete bags", "slab volume", "cement sand aggregate", "m20 mix"],
  about:
    "Concrete for a slab, footing or round columns: volume in m³ or cubic yards, premix bags, or cement, sand and aggregate for a site mix.",
  options: {
    defaults: { shape: "slab", unit: "m", l: 3, w: 3, d: 10, dia: 30, n: 1, waste: 0, mix: "m20" },
    fields: [
      {
        key: "shape",
        label: "Shape",
        type: "segmented",
        choices: [
          ["slab", "Slab or footing"],
          ["column", "Round columns"],
        ],
      },
      {
        key: "unit",
        label: "Units",
        type: "segmented",
        choices: [
          ["m", "m and cm"],
          ["ft", "ft and in"],
        ],
      },
      { key: "l", label: "Length (slab) or height (column)", type: "number", min: 0.01, max: 10000, step: 0.01 },
      {
        key: "w",
        label: "Width",
        type: "number",
        min: 0.01,
        max: 10000,
        step: 0.01,
        when: (o) => o.shape !== "column",
      },
      {
        key: "d",
        label: "Depth (cm or in)",
        type: "number",
        min: 0.1,
        max: 1000,
        step: 0.1,
        when: (o) => o.shape !== "column",
      },
      {
        key: "dia",
        label: "Diameter (cm or in)",
        type: "number",
        min: 1,
        max: 1000,
        step: 0.5,
        when: (o) => o.shape === "column",
      },
      { key: "n", label: "How many", type: "number", min: 1, max: 10000, step: 1 },
      { key: "waste", label: "Extra for spills", type: "number", min: 0, max: 50, unit: "%" },
      { key: "mix", label: "Site mix", type: "select", choices: Object.entries(MIX).map(([k, v]) => [k, v[0]]) },
    ],
  },
  async run(_, o) {
    if (o.shape !== "slab" && o.shape !== "column") throw new ToolError("Pick a shape.");
    const ft = o.unit === "ft";
    const big = num(o.l, "Length", 0.01, 10000);
    const small = (v: number) => (ft ? v / 12 : v / 100);
    const one =
      o.shape === "slab"
        ? big * num(o.w, "Width", 0.01, 10000) * small(num(o.d, "Depth", 0.1, 1000))
        : Math.PI * (small(num(o.dia, "Diameter", 1, 1000)) / 2) ** 2 * big;
    const vol = one * num(o.n, "Count", 1, 10000) * (1 + num(o.waste, "Extra", 0, 50) / 100);
    const m3 = ft ? vol * 0.028316846592 : vol;
    const cuft = m3 / 0.028316846592;
    const [name, ...parts] = (Object.hasOwn(MIX, o.mix) ? MIX[o.mix] : MIX.m20)!;
    const cement = (m3 * 1.54) / (parts[0]! + parts[1]! + parts[2]!);
    return {
      primary: { label: ft ? "cubic yards" : "m³", value: ft ? (cuft / 27).toFixed(2) : m3.toFixed(3) },
      rows: [
        [ft ? "Cubic feet" : "Cubic yards", ft ? cuft.toFixed(2) : (cuft / 27).toFixed(2)],
        ...BAGS_US.map(([b, y]) => [`Premix, ${b}`, String(buy(cuft / y))] as [string, string]),
        [`${name}: cement`, `${Math.round(cement * 1440)} kg = ${buy((cement * 1440) / 50)} bags of 50 kg`],
        [`${name}: sand`, `${(cement * parts[1]!).toFixed(3)} m³`],
        [`${name}: aggregate`, `${(cement * parts[2]!).toFixed(3)} m³`],
      ],
      note: "Ready-mix suppliers sell by the m³ or yd³: order 5–10% over.",
    };
  },
  examples: [
    {
      name: "10 × 10 ft slab, 4 in",
      input: null,
      opts: { unit: "ft", l: 10, w: 10, d: 4 },
      expect: (o) => o.primary.value === "1.23" && row(o, "Premix, 80 lb bag") === "56",
    },
    {
      name: "3 × 3 m × 10 cm, M20",
      input: null,
      expect: (o) =>
        o.primary.value === "0.900" &&
        row(o, "M20 (1 : 1.5 : 3): cement") === "363 kg = 8 bags of 50 kg" &&
        row(o, "M20 (1 : 1.5 : 3): sand") === "0.378 m³",
    },
    {
      name: "edge: 4 columns 30 cm × 3 m",
      input: null,
      opts: { shape: "column", l: 3, dia: 30, n: 4 },
      expect: (o) => o.primary.value === "0.848",
    },
    { name: "invalid: no depth", input: null, opts: { d: 0 }, error: "Depth" },
  ],
});
export default def;
