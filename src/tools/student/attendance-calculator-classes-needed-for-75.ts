import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { attended: number; held: number; target: number };

// To reach t: attend x more in a row with (a + x) ÷ (h + x) ≥ t → x = ⌈(t·h − a) ÷ (1 − t)⌉. Above t: you can miss
// y with a ÷ (h + y) ≥ t → y = ⌊a ÷ t − h⌋. Check: 45 of 70 (64.29%) → 30 more for 75% (75 of 100); 60 of 70 → can miss 10.
const def = calc<Opt>({
  id: "attendance-calculator-classes-needed-for-75",
  name: "Attendance Calculator (classes needed for 75%)",
  category: "Student",
  keywords: [
    "attendance calculator",
    "75 percent attendance",
    "classes to attend",
    "bunk calculator",
    "attendance percentage",
    "how many classes can i miss",
  ],
  about:
    "Your attendance percentage, how many classes in a row you must attend to reach 75% (or any target), or how many you can miss and stay above it.",
  options: {
    defaults: { attended: 45, held: 70, target: 75 },
    fields: [
      { key: "attended", label: "Classes attended", type: "number", min: 0, max: 100000, step: 1 },
      { key: "held", label: "Classes held", type: "number", min: 1, max: 100000, step: 1 },
      { key: "target", label: "Target", type: "number", min: 1, max: 99, step: 1, unit: "%" },
    ],
  },
  async run(_, o) {
    const a = Math.round(num(o.attended, "Classes attended", 0, 100000));
    const h = Math.round(num(o.held, "Classes held", 1, 100000));
    if (a > h) throw new ToolError("You can't have attended more classes than were held.");
    const t = num(o.target, "Target", 1, 99) / 100;
    const pct = (a / h) * 100;
    if (a / h >= t) {
      const y = Math.floor(a / t - h + 1e-9);
      return {
        primary: { label: "you can miss", value: `${y} class${y === 1 ? "" : "es"}` },
        rows: [
          ["Attendance now", `${pct.toFixed(2)}%`],
          ["After missing them", `${((a / (h + y)) * 100).toFixed(2)}%`],
        ],
      };
    }
    const x = Math.ceil((t * h - a) / (1 - t) - 1e-9);
    return {
      primary: { label: "attend in a row", value: `${x} more class${x === 1 ? "" : "es"}` },
      rows: [
        ["Attendance now", `${pct.toFixed(2)}%`],
        ["Then", `${(((a + x) / (h + x)) * 100).toFixed(2)}% (${a + x} of ${h + x})`],
      ],
    };
  },
  examples: [
    {
      name: "short of 75%",
      input: null,
      expect: (o) =>
        o.primary.value === "30 more classes" &&
        row(o, "Attendance now") === "64.29%" &&
        row(o, "Then") === "75.00% (75 of 100)",
    },
    {
      name: "above 75%",
      input: null,
      opts: { attended: 60 },
      expect: (o) => o.primary.value === "10 classes" && row(o, "After missing them") === "75.00%",
    },
    {
      name: "edge: exactly 75%",
      input: null,
      opts: { attended: 3, held: 4 },
      expect: (o) => o.primary.value === "0 classes",
    },
    {
      name: "invalid: attended more than held",
      input: null,
      opts: { attended: 80 },
      error: "more classes than were held",
    },
  ],
});
export default def;
