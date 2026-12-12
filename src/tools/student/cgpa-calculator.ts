import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { sems: string; max: number };

// CGPA = Σ(SGPA × credits) ÷ Σ credits; without credits, the plain average. Check: 8.2×22, 7.8×24, 8.6×20, 9.0×22
// → 737.6 ÷ 88 = 8.38.
const def = calc<Opt>({
  id: "cgpa-calculator",
  name: "CGPA Calculator",
  category: "Student",
  keywords: ["cgpa calculator", "cumulative gpa", "sgpa to cgpa", "overall gpa", "semester wise cgpa", "cgpa"],
  about:
    "Your cumulative grade point average from each semester's SGPA (or GPA) and credits, and what you need next semester to reach a target.",
  options: {
    defaults: { sems: "8.2, 22\n7.8, 24\n8.6, 20\n9.0, 22", max: 10 },
    fields: [
      { key: "sems", label: "Semesters: SGPA, credits (credits optional)", type: "text", multiline: true },
      { key: "max", label: "Scale out of", type: "number", min: 1, max: 100 },
    ],
  },
  async run(_, o) {
    const max = Number(o.max);
    if (!Number.isFinite(max) || max < 1 || max > 100) throw new ToolError("The scale must be from 1 to 100.");
    const list = String(o.sems ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const [g, c] = l.split(/[,\s]+/).map(Number);
        if (!Number.isFinite(g) || g! < 0 || g! > max)
          throw new ToolError(`Each SGPA must be from 0 to ${max} ("${l.slice(0, 20)}").`);
        if (c !== undefined && (!Number.isFinite(c) || c <= 0))
          throw new ToolError(`Credits must be more than 0 ("${l.slice(0, 20)}").`);
        return { g: g!, c: c ?? 1 };
      });
    if (!list.length) throw new ToolError("Add a semester.");
    const cr = list.reduce((a, s) => a + s.c, 0);
    const cg = list.reduce((a, s) => a + s.g * s.c, 0) / cr;
    return {
      primary: { label: `CGPA (out of ${max})`, value: cg.toFixed(2) },
      rows: [
        ["Semesters", String(list.length)],
        ["Total credits", String(+cr.toFixed(2))],
        ["Best semester", Math.max(...list.map((s) => s.g)).toFixed(2)],
        ["Plain average of SGPAs", (list.reduce((a, s) => a + s.g, 0) / list.length).toFixed(2)],
      ],
    };
  },
  examples: [
    {
      name: "four semesters",
      input: null,
      expect: (o) => o.primary.value === "8.38" && row(o, "Total credits") === "88",
    },
    {
      name: "no credits: plain average",
      input: null,
      opts: { sems: "8\n9" },
      expect: (o) => o.primary.value === "8.50",
    },
    {
      name: "edge: 4.0 scale",
      input: null,
      opts: { sems: "3.5, 15\n3.9, 15", max: 4 },
      expect: (o) => o.primary.value === "3.70",
    },
    { name: "invalid: over the scale", input: null, opts: { sems: "11, 20" }, error: "from 0 to 10" },
  ],
});
export default def;
