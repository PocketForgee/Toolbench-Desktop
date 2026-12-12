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

type Opt = Body & { steps: number; sex: string };

// Step length ≈ height × 0.415 (men) or × 0.413 (women), the usual pedometer rule. Energy: the ACSM walking equation's
// net cost, 0.1 ml O₂ per kg per metre ≈ 0.5 kcal per kg per km (5 kcal a litre of O₂). Cross-checks: 10,000 steps,
// man of 175 cm, 70 kg → 7.26 km, 254 kcal; 4.51 miles; a woman of 160 cm takes 66.1 cm steps.
const def = calc<Opt>({
  id: "steps-to-distance-and-calories",
  name: "Steps to Distance & Calories",
  category: "Health",
  keywords: ["steps to km", "steps to miles", "10000 steps", "pedometer", "step length", "walking calories"],
  about: "How far your steps took you and about how many calories they burned, from your height and weight.",
  options: {
    defaults: { ...BODY_DEFAULTS, steps: 10000, sex: "male" },
    fields: [
      { key: "steps", label: "Steps", type: "number", min: 1, max: 200000, step: 100 },
      {
        key: "sex",
        label: "Sex",
        type: "segmented",
        choices: [
          ["male", "Male"],
          ["female", "Female"],
        ],
      },
      UNIT_FIELD,
      ...HEIGHT_FIELDS,
      ...WEIGHT_FIELDS,
    ],
  },
  async run(_, o) {
    if (o.sex !== "male" && o.sex !== "female") throw new ToolError("Pick male or female.");
    const steps = num(o.steps, "Steps", 1, 200000);
    const stride = cmOf(o) * (o.sex === "male" ? 0.415 : 0.413);
    const km = (steps * stride) / 100000;
    return {
      primary: { label: "km", value: km.toFixed(2) },
      rows: [
        ["Miles", (km / 1.609344).toFixed(2)],
        ["Calories", `${Math.round(0.5 * kgOf(o) * km)} kcal`],
        ["Step length", `${stride.toFixed(1)} cm`],
      ],
      note: est("Step = height × 0.415 (men) or 0.413 (women); ACSM walking cost ≈ 0.5 kcal per kg per km"),
    };
  },
  examples: [
    {
      name: "10,000 steps, 175 cm, 70 kg",
      input: null,
      expect: (o) => o.primary.value === "7.26" && row(o, "Calories") === "254 kcal" && row(o, "Miles") === "4.51",
    },
    {
      name: "woman of 160 cm",
      input: null,
      opts: { sex: "female", cm: 160 },
      expect: (o) => row(o, "Step length") === "66.1 cm",
    },
    { name: "edge: one step", input: null, opts: { steps: 1 }, expect: (o) => o.primary.value === "0.00" },
    { name: "invalid: 0 steps", input: null, opts: { steps: 0 }, error: "Steps" },
  ],
});
export default def;
