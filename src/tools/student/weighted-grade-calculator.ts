import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { parts: string };

// Σ(score × weight) ÷ Σ weight, so weights that don't add to 100 (some work not graded yet) still give your grade so
// far. Check: homework 20% 92, quizzes 15% 78, midterm 25% 85, project 10% 95 → 6,085 ÷ 70 = 86.93%.
const def = calc<Opt>({
  id: "weighted-grade-calculator",
  name: "Weighted Grade Calculator",
  category: "Student",
  keywords: [
    "weighted grade calculator",
    "grade calculator",
    "course grade",
    "weighted average grade",
    "class grade",
    "category weights",
  ],
  about:
    "Your course grade from each category's weight and score (homework, quizzes, exams), including how much of the grade is still to come.",
  options: {
    defaults: { parts: "Homework, 20, 92\nQuizzes, 15, 78\nMidterm, 25, 85\nProject, 10, 95" },
    fields: [{ key: "parts", label: "Categories: name, weight %, score %", type: "text", multiline: true }],
  },
  async run(_, o) {
    const list = String(o.parts ?? "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const p = l.split(",").map((s) => s.trim());
        const [w, s] = [Number(p[1]), Number(p[2])];
        if (p.length < 3 || !Number.isFinite(w) || w <= 0 || w > 100 || !Number.isFinite(s) || s < 0 || s > 200)
          throw new ToolError(`Write each as "name, weight %, score %" ("${l.slice(0, 30)}").`);
        return { name: p[0]!, w, s };
      });
    if (!list.length) throw new ToolError("Add a category.");
    const W = list.reduce((a, x) => a + x.w, 0);
    if (W > 100.001) throw new ToolError(`The weights add up to ${+W.toFixed(2)}%, more than 100.`);
    const g = list.reduce((a, x) => a + x.w * x.s, 0) / W;
    return {
      primary: { label: "grade so far", value: `${g.toFixed(2)}%` },
      rows: [
        ["Weight graded", `${+W.toFixed(2)}%`],
        ["Still to come", `${+(100 - W).toFixed(2)}%`],
        ["Points earned of 100", ((g * W) / 100).toFixed(2)],
      ],
      table: {
        caption: "By category",
        head: ["Category", "Weight", "Score", "Adds"],
        rows: list.map((x) => [x.name, `${x.w}%`, `${x.s}%`, ((x.w * x.s) / 100).toFixed(2)]),
      },
    };
  },
  examples: [
    {
      name: "70% graded so far",
      input: null,
      expect: (o) =>
        o.primary.value === "86.93%" && row(o, "Still to come") === "30%" && row(o, "Points earned of 100") === "60.85",
    },
    {
      name: "full course",
      input: null,
      opts: { parts: "Work, 40, 80\nExam, 60, 70" },
      expect: (o) => o.primary.value === "74.00%",
    },
    {
      name: "edge: one category",
      input: null,
      opts: { parts: "Exam, 100, 64.5" },
      expect: (o) => o.primary.value === "64.50%",
    },
    { name: "invalid: weights over 100", input: null, opts: { parts: "A, 60, 80\nB, 60, 80" }, error: "more than 100" },
  ],
});
export default def;
