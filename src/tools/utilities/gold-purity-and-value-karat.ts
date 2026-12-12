import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";
import { money } from "../_lib/money";

type Opt = { karat: string; weight: number; unit: string; price: number; making: number; tax: number };

const KARAT: Record<string, [string, number]> = {
  "24": ["24K (999)", 0.999],
  "22": ["22K (916)", 0.916],
  "21": ["21K (875)", 0.875],
  "18": ["18K (750)", 0.75],
  "14": ["14K (585)", 0.585],
  "10": ["10K (417)", 0.417],
  "9": ["9K (375)", 0.375],
};
const GRAMS: Record<string, [string, number]> = {
  g: ["grams", 1],
  tola: ["tola (11.6638 g)", 11.6638038],
  ozt: ["troy ounces (31.1035 g)", 31.1034768],
  sovereign: ["sovereign / pavan (8 g)", 8],
};

// Value = weight in grams × fineness × price of pure gold a gram; then making charges and tax. The hallmark
// fineness (916 for 22K) is what the price applies to. Check: 10 g of 22K at 7,500 a gram of 24K-equivalent pure gold
// (price ÷ 0.999 per pure gram) → 9.16 g pure, gold value 68,768.77; +12% making 8,252.25; +3% GST 2,310.63 → 79,331.65.
const def = calc<Opt>({
  id: "gold-purity-and-value-karat",
  name: "Gold Purity & Value (karat)",
  category: "Utilities",
  keywords: [
    "gold value calculator",
    "22k gold price",
    "karat calculator",
    "gold purity",
    "hallmark 916",
    "jewellery price",
  ],
  about:
    "What a piece of gold is worth: pure gold content by karat or hallmark, value at today's 24K rate, plus making charges and tax, in grams, tola or troy ounces.",
  options: {
    defaults: { karat: "22", weight: 10, unit: "g", price: 7500, making: 12, tax: 3 },
    fields: [
      { key: "karat", label: "Purity", type: "select", choices: Object.entries(KARAT).map(([k, v]) => [k, v[0]]) },
      { key: "weight", label: "Weight", type: "number", min: 0.001, max: 1e6, step: 0.001 },
      { key: "unit", label: "Weight in", type: "select", choices: Object.entries(GRAMS).map(([k, v]) => [k, v[0]]) },
      { key: "price", label: "24K (999) price a gram", type: "number", min: 0, max: 1e7, step: 0.01 },
      { key: "making", label: "Making charges", type: "number", min: 0, max: 100, step: 0.5, unit: "%" },
      { key: "tax", label: "Tax (GST in India is 3%)", type: "number", min: 0, max: 50, step: 0.5, unit: "%" },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(KARAT, o.karat)) throw new ToolError("Pick a purity.");
    if (!Object.hasOwn(GRAMS, o.unit)) throw new ToolError("Pick a weight unit.");
    const g = num(o.weight, "Weight", 0.001, 1e6) * GRAMS[o.unit]![1];
    const fine = KARAT[o.karat]![1];
    const pure = g * fine;
    const gold = (pure * num(o.price, "Price", 0, 1e7)) / 0.999;
    const making = (gold * num(o.making, "Making charges", 0, 100)) / 100;
    const tax = ((gold + making) * num(o.tax, "Tax", 0, 50)) / 100;
    return {
      primary: { label: "total price", value: money(gold + making + tax) },
      rows: [
        ["Pure gold in it", `${pure.toFixed(3)} g (${(fine * 100).toFixed(1)}%)`],
        ["Gold value", money(gold)],
        ["Making charges", money(making)],
        ["Tax", money(tax)],
        ["Rate for this purity", `${money(gold / g)} a gram`],
      ],
      note: "Selling old gold: jewellers pay the gold value less a deduction, not the making charges or tax.",
    };
  },
  examples: [
    {
      name: "10 g of 22K",
      input: null,
      expect: (o) =>
        o.primary.value === "79,331.65" &&
        row(o, "Pure gold in it") === "9.160 g (91.6%)" &&
        row(o, "Gold value") === "68,768.77",
    },
    {
      name: "one tola of 24K, no extras",
      input: null,
      opts: { karat: "24", weight: 1, unit: "tola", making: 0, tax: 0 },
      expect: (o) => o.primary.value === "87,478.53",
    },
    {
      name: "edge: 18K rate",
      input: null,
      opts: { karat: "18", making: 0, tax: 0 },
      expect: (o) => row(o, "Rate for this purity") === "5,630.63 a gram",
    },
    { name: "invalid: weight 0", input: null, opts: { weight: 0 }, error: "Weight" },
  ],
});
export default def;
