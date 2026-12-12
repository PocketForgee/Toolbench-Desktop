import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { scale: string; courses: string };

export const SCALES: Record<string, [string, Record<string, number>]> = {
  us4: [
    "US 4.0",
    {
      "A+": 4,
      A: 4,
      "A-": 3.7,
      "B+": 3.3,
      B: 3,
      "B-": 2.7,
      "C+": 2.3,
      C: 2,
      "C-": 1.7,
      "D+": 1.3,
      D: 1,
      "D-": 0.7,
      F: 0,
    },
  ],
  us43: [
    "US 4.3 (A+ = 4.3)",
    {
      "A+": 4.3,
      A: 4,
      "A-": 3.7,
      "B+": 3.3,
      B: 3,
      "B-": 2.7,
      "C+": 2.3,
      C: 2,
      "C-": 1.7,
      "D+": 1.3,
      D: 1,
      "D-": 0.7,
      F: 0,
    },
  ],
  in10: ["India 10-point", { O: 10, "A+": 9, A: 8, "B+": 7, B: 6, C: 5, P: 4, F: 0, AB: 0 }],
};

/** "Maths, A-, 4" lines; the grade may also be a number already on the scale. */
export function courses(text: string, scale: Record<string, number>, max: number) {
  return String(text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const p = l.split(",").map((s) => s.trim());
      if (p.length < 3) throw new ToolError(`Write each course as "name, grade, credits" ("${l.slice(0, 30)}").`);
      const g = p[1]!.toUpperCase();
      const pts = Object.hasOwn(scale, g) ? scale[g]! : Number(g);
      const cr = Number(p[2]);
      if (!Number.isFinite(pts) || pts < 0 || pts > max) throw new ToolError(`"${p[1]}" isn't a grade on this scale.`);
      if (!Number.isFinite(cr) || cr <= 0 || cr > 50)
        throw new ToolError(`Credits must be more than 0 ("${l.slice(0, 30)}").`);
      return { name: p[0]!, grade: p[1]!, pts, cr };
    });
}

// GPA = Σ(grade points × credits) ÷ Σ credits. Check (US 4.0): Maths A- 4, Physics B+ 3, English A 3, Lab B 1
// → (14.8 + 9.9 + 12 + 3) ÷ 11 = 3.609 → 3.61.
const def = calc<Opt>({
  id: "gpa-calculator",
  name: "GPA Calculator",
  category: "Student",
  keywords: ["gpa calculator", "grade point average", "sgpa calculator", "semester gpa", "college gpa", "4.0 scale"],
  about:
    "Your grade point average for a term from each course's grade and credits, on the US 4.0 scale or the Indian 10-point scale.",
  options: {
    defaults: { scale: "us4", courses: "Maths, A-, 4\nPhysics, B+, 3\nEnglish, A, 3\nLab, B, 1" },
    fields: [
      { key: "scale", label: "Scale", type: "segmented", choices: Object.entries(SCALES).map(([k, v]) => [k, v[0]]) },
      { key: "courses", label: "Courses: name, grade, credits", type: "text", multiline: true },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(SCALES, o.scale)) throw new ToolError("Pick a grading scale.");
    const sc = SCALES[o.scale]!;
    const max = Math.max(...Object.values(sc[1]));
    const list = courses(o.courses, sc[1], max);
    if (!list.length) throw new ToolError("Add a course.");
    const cr = list.reduce((a, c) => a + c.cr, 0);
    const pts = list.reduce((a, c) => a + c.pts * c.cr, 0);
    return {
      primary: { label: `GPA (out of ${max})`, value: (pts / cr).toFixed(2) },
      rows: [
        ["Credits", String(+cr.toFixed(2))],
        ["Grade points", String(+pts.toFixed(2))],
      ],
      table: {
        caption: "Courses",
        head: ["Course", "Grade", "Points", "Credits"],
        rows: list.map((c) => [c.name, c.grade, String(c.pts), String(c.cr)]),
      },
    };
  },
  examples: [
    {
      name: "four courses on 4.0",
      input: null,
      expect: (o) => o.primary.value === "3.61" && row(o, "Credits") === "11",
    },
    {
      name: "Indian 10-point",
      input: null,
      opts: { scale: "in10", courses: "DSA, O, 4\nDBMS, A+, 3\nOS, B+, 3" },
      expect: (o) => o.primary.value === "8.80",
    },
    {
      name: "edge: numeric grade",
      input: null,
      opts: { courses: "X, 3.5, 2" },
      expect: (o) => o.primary.value === "3.50",
    },
    { name: "invalid: unknown grade", input: null, opts: { courses: "X, Q, 3" }, error: "isn't a grade" },
  ],
});
export default def;
