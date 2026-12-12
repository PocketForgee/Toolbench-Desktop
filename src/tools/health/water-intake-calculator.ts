import { calc, row } from "../_lib/calc";
import { BODY_DEFAULTS, est, kgOf, num, UNIT_FIELD, WEIGHT_FIELDS, type Body } from "../_lib/health";

type Opt = Body & { mins: number; hot: boolean };

// A common guide: 35 ml per kg of body weight a day, plus about 0.5 L for every 30 minutes of exercise (ACSM fluid
// replacement), plus 0.5 L in hot weather. EFSA's adequate total water intake (drinks and food) is 2.5 L for men and
// 2.0 L for women. Cross-checks: 70 kg, no exercise → 2.45 L; 30 minutes more → 2.95 L; 60 kg in the heat → 2.6 L.
const def = calc<Opt>({
  id: "water-intake-calculator",
  name: "Water Intake Calculator",
  category: "Health",
  keywords: ["water intake", "how much water", "hydration", "daily water", "litres of water", "glasses of water"],
  about: "How much water to drink in a day from your weight, exercise and the weather, in litres and glasses.",
  options: {
    defaults: { ...BODY_DEFAULTS, mins: 0, hot: false },
    fields: [
      UNIT_FIELD,
      ...WEIGHT_FIELDS,
      { key: "mins", label: "Exercise", type: "number", min: 0, max: 600, step: 5, unit: "minutes" },
      { key: "hot", label: "Hot weather", type: "toggle" },
    ],
  },
  async run(_, o) {
    const l = kgOf(o) * 0.035 + (num(o.mins, "Exercise", 0, 600) / 30) * 0.5 + (o.hot === true ? 0.5 : 0);
    return {
      primary: { label: "litres a day", value: l.toFixed(2) },
      rows: [
        ["Glasses (250 ml)", String(Math.ceil(l / 0.25))],
        ["US fluid ounces", (l / 0.0295735295625).toFixed(0)],
      ],
      note: est(
        "35 ml per kg + 0.5 L per 30 min of exercise + 0.5 L in heat; food gives about a fifth of your water. Kidney or heart conditions need a doctor's limit",
      ),
    };
  },
  examples: [
    { name: "70 kg", input: null, expect: (o) => o.primary.value === "2.45" && row(o, "Glasses (250 ml)") === "10" },
    { name: "with 30 minutes of exercise", input: null, opts: { mins: 30 }, expect: (o) => o.primary.value === "2.95" },
    {
      name: "edge: 60 kg in the heat",
      input: null,
      opts: { kg: 60, hot: true },
      expect: (o) => o.primary.value === "2.60",
    },
    { name: "invalid: 900 kg", input: null, opts: { kg: 900 }, error: "Weight" },
  ],
});
export default def;
