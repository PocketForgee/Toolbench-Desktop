import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import {
  BODY_DEFAULTS,
  cmOf,
  est,
  HEIGHT_FIELDS,
  kgOf,
  num,
  UNIT_FIELD,
  WEIGHT_FIELDS,
  type Body,
} from "../_lib/health";
import { fmtNum } from "../../core/format";

type Opt = Body & { sex: string; age: number; act: string };

export const ACTIVITY = {
  "1.2": "Little or no exercise",
  "1.375": "Light: 1–3 days a week",
  "1.55": "Moderate: 3–5 days a week",
  "1.725": "Hard: 6–7 days a week",
  "1.9": "Very hard or a physical job",
} as const;

/** Mifflin–St Jeor (1990) resting energy in kcal a day. */
export const mifflin = (kg: number, cm: number, age: number, male: boolean) =>
  10 * kg + 6.25 * cm - 5 * age + (male ? 5 : -161);

// TDEE = BMR × activity factor (McArdle). Weight change at ~7,700 kcal per kg of body fat: 0.5 kg a week ≈ 550 kcal a
// day. Cross-checks: man, 30, 80 kg, 180 cm → BMR 1,780, moderate 2,759; woman, 25, 60 kg, 165 cm → BMR 1,345;
// sedentary is BMR × 1.2.
const def = calc<Opt>({
  id: "calorie-calculator-tdee",
  name: "Calorie Calculator (TDEE)",
  category: "Health",
  keywords: ["calorie calculator", "tdee", "bmr", "maintenance calories", "calories to lose weight", "mifflin st jeor"],
  about: "Calories you burn in a day (BMR × activity) and how much to eat to keep, lose or gain weight.",
  options: {
    defaults: { ...BODY_DEFAULTS, sex: "male", age: 30, act: "1.55" },
    fields: [
      {
        key: "sex",
        label: "Sex",
        type: "segmented",
        choices: [
          ["male", "Male"],
          ["female", "Female"],
        ],
      },
      { key: "age", label: "Age", type: "number", min: 15, max: 100, step: 1 },
      UNIT_FIELD,
      ...WEIGHT_FIELDS,
      ...HEIGHT_FIELDS,
      { key: "act", label: "Activity", type: "select", choices: Object.entries(ACTIVITY) },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(ACTIVITY, o.act)) throw new ToolError("Pick an activity level.");
    if (o.sex !== "male" && o.sex !== "female") throw new ToolError("Pick male or female.");
    const bmr = mifflin(kgOf(o), cmOf(o), num(o.age, "Age", 15, 100), o.sex === "male");
    const tdee = bmr * Number(o.act);
    const k = (v: number) => `${fmtNum(Math.round(v), 0)} kcal`;
    return {
      primary: { label: "calories a day to keep your weight", value: fmtNum(Math.round(tdee), 0) },
      rows: [
        ["BMR (at rest)", k(bmr)],
        ["Lose 0.25 kg a week", k(tdee - 275)],
        ["Lose 0.5 kg a week", k(tdee - 550)],
        ["Gain 0.25 kg a week", k(tdee + 275)],
      ],
      note: est(
        "Mifflin–St Jeor equation × activity factor; don't go below about 1,200 kcal (women) or 1,500 (men) without advice",
      ),
    };
  },
  examples: [
    {
      name: "man, 30, 80 kg, 180 cm, moderate",
      input: null,
      opts: { kg: 80, cm: 180 },
      expect: (o) => row(o, "BMR (at rest)") === "1,780 kcal" && o.primary.value === "2,759",
    },
    {
      name: "woman, 25, 60 kg, 165 cm",
      input: null,
      opts: { sex: "female", age: 25, kg: 60, cm: 165, act: "1.2" },
      expect: (o) => row(o, "BMR (at rest)") === "1,345 kcal" && o.primary.value === "1,614",
    },
    {
      name: "edge: imperial",
      input: null,
      opts: { unit: "imperial", lb: 176.37, ft: 5, inch: 10.87, kg: 1, cm: 50 },
      expect: (o) => row(o, "BMR (at rest)") === "1,780 kcal",
    },
    { name: "invalid: age 10", input: null, opts: { age: 10 }, error: "Age" },
  ],
});
export default def;
