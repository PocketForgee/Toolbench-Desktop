import { ToolError } from "../../core/types";
import { calc, num } from "../_lib/calc";

type Opt = { rule: string; dir: string; value: number; mul: number; add: number };

// Each rule is the board's or university's published formula, as percentage = (CGPA + add) × mul.
const RULES: Record<string, [string, number, number]> = {
  cbse: ["CBSE (× 9.5)", 9.5, 0],
  vtu: ["VTU ((CGPA − 0.75) × 10)", 10, -0.75],
  gtu: ["GTU ((CGPA − 0.5) × 10)", 10, -0.5],
  anna: ["Anna University (× 10)", 10, 0],
  ten: ["Simple × 10", 10, 0],
  custom: ["Custom", 0, 0],
};

const def = calc<Opt>({
  id: "cgpa-to-percentage",
  name: "CGPA to Percentage",
  category: "Student",
  keywords: [
    "cgpa to percentage",
    "percentage to cgpa",
    "cbse cgpa",
    "vtu percentage",
    "convert cgpa",
    "sgpa to percentage",
  ],
  about:
    "Convert a 10-point CGPA to a percentage, or back, using the formula your board or university publishes (CBSE, VTU, GTU, Anna University) or your own.",
  options: {
    defaults: { rule: "cbse", dir: "toPct", value: 8.4, mul: 10, add: 0 },
    fields: [
      { key: "rule", label: "Formula", type: "select", choices: Object.entries(RULES).map(([k, v]) => [k, v[0]]) },
      {
        key: "dir",
        label: "Convert",
        type: "segmented",
        choices: [
          ["toPct", "CGPA → %"],
          ["toCgpa", "% → CGPA"],
        ],
      },
      { key: "value", label: "Value", type: "number", min: 0, max: 100, step: 0.01 },
      {
        key: "mul",
        label: "Multiply by",
        type: "number",
        min: 0.1,
        max: 100,
        step: 0.05,
        when: (o) => o.rule === "custom",
      },
      {
        key: "add",
        label: "Add to CGPA first",
        type: "number",
        min: -10,
        max: 10,
        step: 0.05,
        when: (o) => o.rule === "custom",
      },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(RULES, o.rule)) throw new ToolError("Pick a formula.");
    const [, m0, a0] = RULES[o.rule]!;
    const mul = o.rule === "custom" ? num(o.mul, "Multiplier", 0.1, 100) : m0;
    const add = o.rule === "custom" ? num(o.add, "Offset", -10, 10) : a0;
    if (o.dir === "toCgpa") {
      const pct = num(o.value, "Percentage", 0, 100);
      const cg = pct / mul - add;
      if (cg > 10.0001 || cg < 0) throw new ToolError("That percentage is outside this formula's range.");
      return { primary: { label: "CGPA", value: cg.toFixed(2) }, rows: [["Formula", RULES[o.rule]![0]]] };
    }
    const cg = num(o.value, "CGPA", 0, 10);
    const pct = Math.max(0, (cg + add) * mul);
    return {
      primary: { label: "percentage", value: `${pct.toFixed(2)}%` },
      rows: [
        [
          "Formula",
          o.rule === "custom" ? `(CGPA ${add < 0 ? "−" : "+"} ${Math.abs(add)}) × ${mul}` : RULES[o.rule]![0],
        ],
      ],
      note: "Use your own board's or university's formula for official forms: they differ.",
    };
  },
  examples: [
    { name: "CBSE 8.4", input: null, expect: (o) => o.primary.value === "79.80%" },
    { name: "VTU 8.4", input: null, opts: { rule: "vtu" }, expect: (o) => o.primary.value === "76.50%" },
    {
      name: "edge: back from 76.5% under VTU",
      input: null,
      opts: { rule: "vtu", dir: "toCgpa", value: 76.5 },
      expect: (o) => o.primary.value === "8.40",
    },
    { name: "invalid: CGPA over 10", input: null, opts: { value: 11 }, error: "CGPA" },
  ],
});
export default def;
