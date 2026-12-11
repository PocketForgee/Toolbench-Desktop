import { ToolError, type CalcResult, type ToolDef } from "../../core/types";

type Opt = { value: number; is: "total" | "long" | "short" };

const PHI = (1 + Math.sqrt(5)) / 2;
const r = (n: number) => String(Math.round(n * 100) / 100);

const def: ToolDef<null, CalcResult, Opt> = {
  id: "golden-ratio-calculator",
  name: "Golden Ratio Calculator",
  category: "Developer",
  template: "calculator",
  keywords: ["golden ratio", "phi", "1.618", "golden section", "layout proportions", "type scale"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Splits a length in the golden ratio (φ ≈ 1.618): give the whole, the long part or the short part and get the other two, plus a φ scale for type and spacing.",
  options: {
    defaults: { value: 960, is: "total" },
    fields: [
      { key: "value", label: "Length", type: "number", min: 0 },
      {
        key: "is",
        label: "This is the",
        type: "segmented",
        choices: [
          ["total", "Whole"],
          ["long", "Long part"],
          ["short", "Short part"],
        ],
      },
    ],
  },
  async run(_, o) {
    if (!(o.value > 0 && o.value < 1e12)) throw new ToolError("Enter a length above 0.");
    const long = o.is === "long" ? o.value : o.is === "short" ? o.value * PHI : o.value / PHI;
    const short = long / PHI;
    return {
      primary: { label: "long part : short part", value: `${r(long)} : ${r(short)}` },
      rows: [
        ["Whole", r(long + short)],
        ["Long part (61.8%)", r(long)],
        ["Short part (38.2%)", r(short)],
      ],
      table: {
        caption: "φ scale from the length you gave",
        head: ["Step", "Size"],
        rows: [-3, -2, -1, 0, 1, 2, 3].map((i) => [
          i === 0 ? "base" : i > 0 ? `× φ^${i}` : `÷ φ^${-i}`,
          r(o.value * PHI ** i),
        ]),
      },
    };
  },
  examples: [
    { name: "a 960px layout", input: null, expect: (o) => o.primary.value === "593.31 : 366.69" },
    {
      name: "edge: from the short part",
      input: null,
      opts: { value: 100, is: "short" },
      expect: (o) => o.rows![0]![1] === "261.8" && o.table!.rows[4]![1] === "161.8",
    },
    { name: "invalid: zero", input: null, opts: { value: 0 }, error: "above 0" },
  ],
};
export default def;
