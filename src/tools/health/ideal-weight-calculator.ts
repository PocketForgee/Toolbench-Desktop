import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { BODY_DEFAULTS, cmOf, est, HEIGHT_FIELDS, showKg, UNIT_FIELD, type Body } from "../_lib/health";

type Opt = Body & { sex: string };

const F: Record<string, { male: [number, number]; female: [number, number] }> = {
  "Devine (1974)": { male: [50, 2.3], female: [45.5, 2.3] },
  "Robinson (1983)": { male: [52, 1.9], female: [49, 1.7] },
  "Miller (1983)": { male: [56.2, 1.41], female: [53.1, 1.36] },
  "Hamwi (1964)": { male: [48, 2.7], female: [45.5, 2.2] },
};

// Each formula: base kg at 5 ft + kg per inch above 5 ft. Cross-checks for a man of 180 cm (70.87 in): Devine 75.0 kg,
// Robinson 72.6, Miller 71.5, Hamwi 77.3; healthy BMI range 59.9–80.7 kg.
const def = calc<Opt>({
  id: "ideal-weight-calculator",
  name: "Ideal Weight Calculator",
  category: "Health",
  keywords: [
    "ideal weight",
    "ideal body weight",
    "devine formula",
    "healthy weight for height",
    "ibw",
    "target weight",
  ],
  about:
    "Ideal body weight for your height and sex by the four standard formulas (Devine, Robinson, Miller, Hamwi) beside the healthy BMI range.",
  options: {
    defaults: { ...BODY_DEFAULTS, cm: 180, sex: "male" },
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
      UNIT_FIELD,
      ...HEIGHT_FIELDS,
    ],
  },
  async run(_, o) {
    if (o.sex !== "male" && o.sex !== "female") throw new ToolError("Pick male or female.");
    const cm = cmOf(o);
    if (cm < 152.4 - 1e-9) throw new ToolError("These formulas start at 5 ft (152.4 cm).");
    const over = cm / 2.54 - 60;
    const vals = Object.entries(F).map(([n, v]) => [n, v[o.sex as "male"][0] + v[o.sex as "male"][1] * over] as const);
    const m = cm / 100;
    return {
      primary: { label: "Devine formula", value: showKg(vals[0]![1], o.unit) },
      rows: [
        ...vals.slice(1).map(([n, v]) => [n, showKg(v, o.unit)] as [string, string]),
        ["Healthy BMI range", `${showKg(18.5 * m * m, o.unit)} – ${showKg(24.9 * m * m, o.unit)}`],
      ],
      note: est("kg at 5 ft + kg per inch above, by each author; frame size and muscle aren't counted"),
    };
  },
  examples: [
    {
      name: "man, 180 cm",
      input: null,
      expect: (o) =>
        o.primary.value === "75.0 kg" &&
        row(o, "Robinson (1983)") === "72.6 kg" &&
        row(o, "Hamwi (1964)") === "77.3 kg",
    },
    {
      name: "woman, 5 ft 5",
      input: null,
      opts: { sex: "female", unit: "imperial", ft: 5, inch: 5 },
      expect: (o) => o.primary.value === "125.7 lb",
    },
    { name: "edge: exactly 5 ft", input: null, opts: { cm: 152.4 }, expect: (o) => o.primary.value === "50.0 kg" },
    { name: "invalid: under 5 ft", input: null, opts: { cm: 140 }, error: "start at 5 ft" },
  ],
});
export default def;
