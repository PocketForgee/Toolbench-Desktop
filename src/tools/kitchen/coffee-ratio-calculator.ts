import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { method: string; find: string; water: number; coffee: number; ratio: number };

/** Common brew ratios (coffee : water by weight); SCA Golden Cup is 55 g per litre ≈ 1 : 18. */
const METHODS: Record<string, [string, number]> = {
  pour: ["Pour-over / drip (1 : 16)", 16],
  golden: ["SCA Golden Cup (1 : 18)", 18.18],
  press: ["French press (1 : 15)", 15],
  aero: ["AeroPress (1 : 13)", 13],
  moka: ["Moka pot (1 : 7)", 7],
  espresso: ["Espresso (1 : 2, yield)", 2],
  cold: ["Cold brew concentrate (1 : 5)", 5],
  custom: ["Custom", 0],
};

// Coffee = water ÷ ratio; water = coffee × ratio (1 ml water ≈ 1 g). Grounds hold about 2 g of water per gram, so the
// cup is water − 2 × coffee (not for espresso, where the ratio is coffee to drink). Checks: 300 ml at 1 : 16 → 18.8 g,
// about 263 ml in the cup; espresso 18 g at 1 : 2 → 36 g out; 20 g French press → 300 ml.
const def = calc<Opt>({
  id: "coffee-ratio-calculator",
  name: "Coffee Ratio Calculator",
  category: "Kitchen",
  keywords: [
    "coffee ratio",
    "coffee to water ratio",
    "how much coffee",
    "pour over ratio",
    "french press ratio",
    "espresso ratio",
  ],
  about:
    "How many grams of coffee for your water, or how much water for your coffee, at the ratio for pour-over, French press, AeroPress, moka, espresso or cold brew.",
  options: {
    defaults: { method: "pour", find: "coffee", water: 300, coffee: 20, ratio: 16 },
    fields: [
      { key: "method", label: "Method", type: "select", choices: Object.entries(METHODS).map(([k, v]) => [k, v[0]]) },
      {
        key: "ratio",
        label: "1 : ratio",
        type: "number",
        min: 1,
        max: 30,
        step: 0.1,
        when: (o) => o.method === "custom",
      },
      {
        key: "find",
        label: "I know",
        type: "segmented",
        choices: [
          ["coffee", "The water"],
          ["water", "The coffee"],
        ],
      },
      {
        key: "water",
        label: "Water",
        type: "number",
        min: 10,
        max: 20000,
        unit: "ml",
        when: (o) => o.find !== "water",
      },
      {
        key: "coffee",
        label: "Coffee",
        type: "number",
        min: 1,
        max: 2000,
        step: 0.5,
        unit: "g",
        when: (o) => o.find === "water",
      },
    ],
  },
  async run(_, o) {
    if (!Object.hasOwn(METHODS, o.method)) throw new ToolError("Pick a method.");
    const r = o.method === "custom" ? num(o.ratio, "Ratio", 1, 30) : METHODS[o.method]![1];
    const espresso = o.method === "espresso";
    const water = o.find === "water" ? num(o.coffee, "Coffee", 1, 2000) * r : num(o.water, "Water", 10, 20000);
    const coffee = o.find === "water" ? num(o.coffee, "Coffee", 1, 2000) : water / r;
    const out: [string, string][] = espresso
      ? [["Shot weight", `${Math.round(water)} g out`]]
      : [
          ["Water", `${Math.round(water)} ml`],
          ["In the cup", `about ${Math.max(0, Math.round(water - 2 * coffee))} ml`],
          ["Level tablespoons", `about ${(coffee / 5.3).toFixed(1)} (5.3 g each)`],
        ];
    return {
      primary:
        o.find === "water"
          ? { label: espresso ? "espresso out" : "water", value: `${Math.round(water)} ${espresso ? "g" : "ml"}` }
          : { label: "coffee", value: `${coffee.toFixed(1)} g` },
      rows: [["Ratio", `1 : ${+r.toFixed(2)}`], ...out],
    };
  },
  examples: [
    {
      name: "300 ml pour-over",
      input: null,
      expect: (o) => o.primary.value === "18.8 g" && row(o, "In the cup") === "about 263 ml",
    },
    {
      name: "espresso 18 g",
      input: null,
      opts: { method: "espresso", find: "water", coffee: 18 },
      expect: (o) => o.primary.value === "36 g",
    },
    {
      name: "edge: water for 20 g in a French press",
      input: null,
      opts: { method: "press", find: "water" },
      expect: (o) => o.primary.value === "300 ml",
    },
    { name: "invalid: unknown method", input: null, opts: { method: "toaster" }, error: "Pick a method" },
  ],
});
export default def;
