import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { est, num } from "../_lib/health";

type Opt = { kcal: number; split: string; p: number; c: number; f: number };

const SPLITS: Record<string, [string, number, number, number]> = {
  balanced: ["Balanced", 30, 40, 30],
  lowcarb: ["Lower carb", 35, 25, 40],
  protein: ["High protein", 40, 35, 25],
  keto: ["Keto", 20, 5, 75],
  dga: ["Dietary Guidelines mid-point", 20, 52.5, 27.5],
};

// Grams = kcal × share ÷ energy per gram (Atwater: protein 4, carbohydrate 4, fat 9). Cross-checks: 2,000 kcal at
// 30/40/30 → 150 g protein, 200 g carbs, 67 g fat; keto 2,000 → 25 g carbs; a custom split must add up to 100%.
const def = calc<Opt>({
  id: "macro-calculator",
  name: "Macro Calculator",
  category: "Health",
  keywords: ["macro calculator", "macros", "protein carbs fat", "iifym", "keto macros", "grams of protein"],
  about: "Grams of protein, carbs and fat a day for your calories and a diet split, with per-meal amounts.",
  options: {
    defaults: { kcal: 2000, split: "balanced", p: 30, c: 40, f: 30 },
    fields: [
      { key: "kcal", label: "Calories a day", type: "number", min: 800, max: 10000, step: 10 },
      {
        key: "split",
        label: "Split",
        type: "select",
        choices: [
          ...Object.entries(SPLITS).map(([k, v]) => [k, `${v[0]} (${v[1]}/${v[2]}/${v[3]})`] as [string, string]),
          ["custom", "Custom"],
        ],
      },
      { key: "p", label: "Protein", type: "number", min: 0, max: 100, unit: "%", when: (o) => o.split === "custom" },
      { key: "c", label: "Carbs", type: "number", min: 0, max: 100, unit: "%", when: (o) => o.split === "custom" },
      { key: "f", label: "Fat", type: "number", min: 0, max: 100, unit: "%", when: (o) => o.split === "custom" },
    ],
  },
  async run(_, o) {
    const kcal = num(o.kcal, "Calories", 800, 10000);
    let s: [number, number, number];
    if (o.split === "custom") {
      s = [num(o.p, "Protein", 0, 100), num(o.c, "Carbs", 0, 100), num(o.f, "Fat", 0, 100)];
      if (Math.abs(s[0] + s[1] + s[2] - 100) > 0.01)
        throw new ToolError(`The split adds up to ${s[0] + s[1] + s[2]}%, not 100%.`);
    } else if (Object.hasOwn(SPLITS, o.split)) s = SPLITS[o.split]!.slice(1) as [number, number, number];
    else throw new ToolError("Pick a split.");
    const g = [(kcal * s[0]) / 400, (kcal * s[1]) / 400, (kcal * s[2]) / 900];
    return {
      primary: { label: "protein a day", value: `${Math.round(g[0]!)} g` },
      rows: [
        ["Carbs", `${Math.round(g[1]!)} g`],
        ["Fat", `${Math.round(g[2]!)} g`],
        [
          "Each of 3 meals",
          `${Math.round(g[0]! / 3)} g P · ${Math.round(g[1]! / 3)} g C · ${Math.round(g[2]! / 3)} g F`,
        ],
      ],
      note: est("Atwater factors: protein and carbs 4 kcal/g, fat 9 kcal/g"),
    };
  },
  examples: [
    {
      name: "2,000 kcal balanced",
      input: null,
      expect: (o) => o.primary.value === "150 g" && row(o, "Carbs") === "200 g" && row(o, "Fat") === "67 g",
    },
    { name: "keto", input: null, opts: { split: "keto" }, expect: (o) => row(o, "Carbs") === "25 g" },
    {
      name: "edge: custom split",
      input: null,
      opts: { split: "custom", p: 25, c: 50, f: 25 },
      expect: (o) => o.primary.value === "125 g",
    },
    { name: "invalid: split not 100%", input: null, opts: { split: "custom", p: 50 }, error: "not 100%" },
  ],
});
export default def;
