import { calc, num, row } from "../_lib/calc";

type Opt = { current: number; weight: number; target: number };

// needed = (target − current × (1 − w)) ÷ w. Check: at 82% with the final worth 30%, an A (90%) needs 108.67%;
// a B (80%) needs 75.33%.
const def = calc<Opt>({
  id: "final-grade-needed",
  name: "Final Grade Needed",
  category: "Student",
  keywords: [
    "final grade calculator",
    "what do i need on my final",
    "final exam score needed",
    "grade needed",
    "exam target",
    "final exam calculator",
  ],
  about:
    "The score you need on the final exam to finish the course with the grade you want, from your grade so far and how much the final counts.",
  options: {
    defaults: { current: 82, weight: 30, target: 90 },
    fields: [
      { key: "current", label: "Grade so far", type: "number", min: 0, max: 200, step: 0.1, unit: "%" },
      { key: "weight", label: "Final exam is worth", type: "number", min: 1, max: 100, step: 0.5, unit: "%" },
      { key: "target", label: "Grade you want", type: "number", min: 0, max: 200, step: 0.1, unit: "%" },
    ],
  },
  async run(_, o) {
    const c = num(o.current, "Grade so far", 0, 200);
    const w = num(o.weight, "Final weight", 1, 100) / 100;
    const t = num(o.target, "Target", 0, 200);
    const need = (t - c * (1 - w)) / w;
    const at = (x: number) => (c * (1 - w) + x * w).toFixed(2) + "%";
    return {
      primary: { label: "you need on the final", value: `${need.toFixed(2)}%` },
      rows: [
        ["If you score 100%", at(100)],
        ["If you score 70%", at(70)],
        ["If you score 0%", at(0)],
      ],
      note:
        need > 100
          ? "That's more than 100%: the target is out of reach unless there's extra credit."
          : need <= 0
            ? "You already have it, even with 0 on the final."
            : undefined,
    };
  },
  examples: [
    {
      name: "aiming for 90",
      input: null,
      expect: (o) => o.primary.value === "108.67%" && o.note!.includes("out of reach"),
    },
    {
      name: "aiming for 80",
      input: null,
      opts: { target: 80 },
      expect: (o) => o.primary.value === "75.33%" && row(o, "If you score 100%") === "87.40%",
    },
    {
      name: "edge: already there",
      input: null,
      opts: { target: 50 },
      expect: (o) => o.note!.startsWith("You already"),
    },
    { name: "invalid: final worth 0", input: null, opts: { weight: 0 }, error: "Final weight" },
  ],
});
export default def;
