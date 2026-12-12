import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { est, num } from "../_lib/health";

type Opt = { sex: string; unit: string; h: number; neck: number; waist: number; hip: number; kg: number };

// US Navy method (Hodgdon & Beckett 1984), centimetres:
//   men   %BF = 495 / (1.0324 − 0.19077·log10(waist − neck) + 0.15456·log10(height)) − 450
//   women %BF = 495 / (1.29579 − 0.35004·log10(waist + hip − neck) + 0.22100·log10(height)) − 450
// Cross-checks: man 178 cm, neck 38, waist 86 → 17.2%; woman 165 cm, neck 33, waist 76, hip 100 → 29.9%;
// inches give the same as their centimetres. ACE categories for the label.
const ACE = {
  male: [
    [6, "essential fat"],
    [14, "athletes"],
    [18, "fitness"],
    [25, "average"],
    [Infinity, "obese"],
  ],
  female: [
    [14, "essential fat"],
    [21, "athletes"],
    [25, "fitness"],
    [32, "average"],
    [Infinity, "obese"],
  ],
} as const;

const def = calc<Opt>({
  id: "body-fat-calculator-navy",
  name: "Body Fat Calculator (Navy)",
  category: "Health",
  keywords: ["body fat", "navy body fat", "body fat percentage", "tape measure", "lean mass", "waist neck"],
  about:
    "Body fat percentage from a tape measure (US Navy method): height, neck and waist, plus hips for women, with fat and lean mass.",
  options: {
    defaults: { sex: "male", unit: "cm", h: 178, neck: 38, waist: 86, hip: 100, kg: 75 },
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
      {
        key: "unit",
        label: "Measured in",
        type: "segmented",
        choices: [
          ["cm", "cm"],
          ["in", "inches"],
        ],
      },
      { key: "h", label: "Height", type: "number", min: 20, max: 272, step: 0.5 },
      { key: "neck", label: "Neck (below the larynx)", type: "number", min: 5, max: 100, step: 0.5 },
      {
        key: "waist",
        label: "Waist (at the navel for men, narrowest for women)",
        type: "number",
        min: 10,
        max: 250,
        step: 0.5,
      },
      {
        key: "hip",
        label: "Hips (widest)",
        type: "number",
        min: 10,
        max: 250,
        step: 0.5,
        when: (o) => o.sex === "female",
      },
      { key: "kg", label: "Weight, kg (for fat mass)", type: "number", min: 0, max: 500, step: 0.1 },
    ],
  },
  async run(_, o) {
    if (o.sex !== "male" && o.sex !== "female") throw new ToolError("Pick male or female.");
    const k = o.unit === "in" ? 2.54 : 1;
    const h = num(o.h, "Height", 20, 272) * k;
    const neck = num(o.neck, "Neck", 5, 100) * k;
    const waist = num(o.waist, "Waist", 10, 250) * k;
    const l = Math.log10;
    let bf: number;
    if (o.sex === "male") {
      if (waist <= neck) throw new ToolError("The waist must be bigger than the neck.");
      bf = 495 / (1.0324 - 0.19077 * l(waist - neck) + 0.15456 * l(h)) - 450;
    } else {
      const hip = num(o.hip, "Hips", 10, 250) * k;
      if (waist + hip <= neck) throw new ToolError("Waist and hips must be bigger than the neck.");
      bf = 495 / (1.29579 - 0.35004 * l(waist + hip - neck) + 0.221 * l(h)) - 450;
    }
    if (!Number.isFinite(bf) || bf < 2 || bf > 75)
      throw new ToolError("These measurements are out of the range the formula works for.");
    const kg = num(o.kg, "Weight", 0, 500);
    const band = ACE[o.sex].find(([lim]) => bf < lim)![1];
    return {
      primary: { label: band, value: `${bf.toFixed(1)}%` },
      rows: kg
        ? [
            ["Fat mass", `${((kg * bf) / 100).toFixed(1)} kg`],
            ["Lean mass", `${(kg - (kg * bf) / 100).toFixed(1)} kg`],
          ]
        : [],
      note: est("US Navy circumference method (Hodgdon & Beckett), ACE categories; usually within 3–4% of a DEXA scan"),
    };
  },
  examples: [
    {
      name: "man 178 cm, neck 38, waist 86",
      input: null,
      expect: (o) => o.primary.value === "17.2%" && row(o, "Fat mass") === "12.9 kg",
    },
    {
      name: "woman 165 cm, neck 33, waist 76, hips 100",
      input: null,
      opts: { sex: "female", h: 165, neck: 33, waist: 76 },
      expect: (o) => o.primary.value === "29.9%",
    },
    {
      name: "edge: inches",
      input: null,
      opts: { unit: "in", h: 178 / 2.54, neck: 38 / 2.54, waist: 86 / 2.54 },
      expect: (o) => o.primary.value === "17.2%",
    },
    { name: "invalid: waist under neck", input: null, opts: { waist: 30 }, error: "bigger than the neck" },
  ],
});
export default def;
