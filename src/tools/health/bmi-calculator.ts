import { calc, row } from "../_lib/calc";
import {
  BODY_DEFAULTS,
  cmOf,
  est,
  HEIGHT_FIELDS,
  kgOf,
  showKg,
  UNIT_FIELD,
  WEIGHT_FIELDS,
  type Body,
} from "../_lib/health";

type Opt = Body & { asian: boolean };

// BMI = kg / m² (WHO). Categories: under 18.5, 18.5–24.9 normal, 25–29.9 overweight, 30+ obese; WHO expert
// consultation (Lancet 2004) cut-offs for Asian populations: 23 overweight, 27.5 obese. Cross-checks: 70 kg, 175 cm →
// 22.9 (NHS BMI calculator); 150 lb, 5 ft 10 → 21.5 (CDC: 703 × lb / in²); healthy range at 180 cm 59.9–80.7 kg.
export function bmiBand(b: number, asian: boolean) {
  if (b < 18.5) return "underweight";
  if (b < (asian ? 23 : 25)) return "healthy weight";
  if (b < (asian ? 27.5 : 30)) return "overweight";
  return "obese";
}

const def = calc<Opt>({
  id: "bmi-calculator",
  name: "BMI Calculator",
  category: "Health",
  keywords: ["bmi", "body mass index", "healthy weight", "overweight", "bmi chart", "weight for height"],
  about:
    "Body mass index from weight and height, its WHO category (with the lower Asian cut-offs if you choose), and the healthy weight range for your height.",
  options: {
    defaults: { ...BODY_DEFAULTS, asian: false },
    fields: [
      UNIT_FIELD,
      ...WEIGHT_FIELDS,
      ...HEIGHT_FIELDS,
      { key: "asian", label: "Use Asian cut-offs (23 / 27.5)", type: "toggle" },
    ],
  },
  async run(_, o) {
    const kg = kgOf(o);
    const m = cmOf(o) / 100;
    const b = kg / (m * m);
    const asian = o.asian === true;
    return {
      primary: { label: bmiBand(b, asian), value: b.toFixed(1) },
      rows: [
        [
          "Healthy range for your height",
          `${showKg(18.5 * m * m, o.unit)} – ${showKg((asian ? 22.9 : 24.9) * m * m, o.unit)}`,
        ],
        ["Categories", asian ? "< 18.5 · 18.5–22.9 · 23–27.4 · 27.5+" : "< 18.5 · 18.5–24.9 · 25–29.9 · 30+"],
      ],
      note: est("BMI = weight (kg) ÷ height (m)², WHO categories; it does not tell muscle from fat"),
    };
  },
  examples: [
    {
      name: "70 kg, 175 cm",
      input: null,
      expect: (o) => o.primary.value === "22.9" && o.primary.label === "healthy weight",
    },
    {
      name: "150 lb, 5 ft 10",
      input: null,
      opts: { unit: "imperial", lb: 150, ft: 5, inch: 10 },
      expect: (o) => o.primary.value === "21.5",
    },
    {
      name: "healthy range at 180 cm",
      input: null,
      opts: { cm: 180 },
      expect: (o) => row(o, "Healthy range for your height") === "59.9 kg – 80.7 kg",
    },
    {
      name: "edge: Asian cut-off",
      input: null,
      opts: { kg: 72, cm: 172, asian: true },
      expect: (o) => o.primary.label === "overweight",
    },
    { name: "invalid: 0 kg", input: null, opts: { kg: 0 }, error: "Weight" },
  ],
});
export default def;
