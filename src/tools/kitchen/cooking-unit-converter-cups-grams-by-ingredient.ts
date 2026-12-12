import { ToolError, type ToolDef } from "../../core/types";
import type { ConvertInput } from "../../templates/Converter";

// Grams in one US cup (236.5882365 mL), spooned and levelled. Sources: King Arthur Baking "Ingredient weight chart"
// (flour, sugars, butter, oats, cocoa, honey, oil) and USDA FoodData Central (milk 244 g, white rice 185 g, table salt 292 g).
// Water is exact from its density (1 g/mL).
const CUP: [id: string, label: string, grams: number][] = [
  ["flour", "Flour (all-purpose, maida)", 120],
  ["atta", "Whole wheat flour (atta)", 113],
  ["sugar", "Sugar (granulated)", 198],
  ["brown", "Brown sugar (packed)", 213],
  ["icing", "Icing sugar", 113],
  ["butter", "Butter", 227],
  ["oil", "Vegetable oil", 198],
  ["water", "Water", 236.5882365],
  ["milk", "Milk", 244],
  ["honey", "Honey", 336],
  ["rice", "Rice (white, uncooked)", 185],
  ["oats", "Rolled oats", 89],
  ["cocoa", "Cocoa powder", 84],
  ["salt", "Table salt", 292],
];
const UNITS: [id: string, label: string, perCup: number | null, grams: number | null][] = [
  ["cup", "Cups (US)", 1, null],
  ["tbsp", "Tablespoons", 16, null],
  ["tsp", "Teaspoons", 48, null],
  ["ml", "Millilitres", 236.5882365, null],
  ["g", "Grams", null, 1],
  ["kg", "Kilograms", null, 1000],
  ["oz", "Ounces", null, 28.349523125],
  ["lb", "Pounds", null, 453.59237],
];

/** Grams for `value` of `unit` of the ingredient. */
function grams(per: number, unit: string, value: number) {
  const u = UNITS.find((x) => x[0] === unit)!;
  return u[3] != null ? value * u[3] : (value / u[2]!) * per;
}

const def: ToolDef<ConvertInput, number, Record<string, never>> = {
  id: "cooking-unit-converter-cups-grams-by-ingredient",
  name: "Cooking Unit Converter (cups ↔ grams by ingredient)",
  category: "Kitchen",
  template: "converter",
  keywords: [
    "cups to grams",
    "grams to cups",
    "flour cups to grams",
    "butter grams",
    "tablespoon to grams",
    "baking conversion",
  ],
  io: { in: "number", out: "number" },
  platforms: ["windows", "android"],
  about:
    "Turns cups, spoons and millilitres into grams and back for each ingredient: a cup of flour weighs far less than a cup of sugar. Uses US cups, spooned and levelled.",
  converter: {
    groups: Object.fromEntries(
      CUP.map(([id, label]) => [id, { label, units: UNITS.map(([u, l]) => [u, l] as [string, string]) }]),
    ),
  },
  async run({ group, value, from, to }) {
    if (!Number.isFinite(value)) throw new ToolError("Enter an amount, like 1.5.");
    if (value < 0) throw new ToolError("Enter an amount of 0 or more.");
    const ing = CUP.find((c) => c[0] === group);
    const u = UNITS.find((x) => x[0] === to);
    if (!ing || !u || !UNITS.some((x) => x[0] === from)) throw new ToolError("Pick an ingredient and units.");
    const g = grams(ing[2], from, value);
    return u[3] != null ? g / u[3] : (g / ing[2]) * u[2]!;
  },
  examples: [
    { name: "1 cup of flour is 120 g", input: { group: "flour", value: 1, from: "cup", to: "g" }, expect: 120 },
    { name: "1 cup of sugar is 198 g", input: { group: "sugar", value: 1, from: "cup", to: "g" }, expect: 198 },
    {
      name: "edge: 1 tablespoon of butter is 14.19 g",
      input: { group: "butter", value: 1, from: "tbsp", to: "g" },
      expect: (o: unknown) => Math.abs((o as number) - 14.1875) < 1e-9,
    },
    {
      name: "invalid: a negative amount",
      input: { group: "flour", value: -1, from: "cup", to: "g" },
      error: "0 or more",
    },
  ],
};
export default def;
