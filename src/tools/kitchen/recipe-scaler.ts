import { ToolError, type ToolDef } from "../../core/types";
import { num } from "../_lib/calc";

type Opt = { from: number; to: number };

const VULGAR: Record<string, number> = {
  "¼": 0.25,
  "½": 0.5,
  "¾": 0.75,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 0.125,
  "⅜": 0.375,
  "⅝": 0.625,
  "⅞": 0.875,
};
const METRIC =
  /^(g|gm|gms|grams?|kg|kilograms?|ml|millilit(?:re|er)s?|l|lit(?:re|er)s?|cl|dl|oz|ounces?|lbs?|pounds?)\b/i;
// One quantity: "1 1/2", "1½", "3/4", "0.5", "2".
const Q = String.raw`(?:\d+\s+\d+\/\d+|\d*[¼½¾⅓⅔⅛⅜⅝⅞]|\d+\/\d+|\d+(?:[.,]\d+)?)`;
const LEAD = new RegExp(String.raw`^(\s*(?:[-•*]\s*)?)(${Q})(?:\s*(-|–|to)\s*(${Q}))?(\s*)(.*)$`);

export function parseQty(s: string): number {
  const t = s.trim();
  let m = /^(\d+)\s+(\d+)\/(\d+)$/.exec(t);
  if (m) return +m[1]! + +m[2]! / +m[3]!;
  m = /^(\d*)([¼½¾⅓⅔⅛⅜⅝⅞])$/.exec(t);
  if (m) return (+m[1]! || 0) + VULGAR[m[2]!]!;
  m = /^(\d+)\/(\d+)$/.exec(t);
  if (m) return +m[2]! ? +m[1]! / +m[2]! : NaN;
  return Number(t.replace(",", "."));
}

/** Kitchen fractions: nearest ⅛, or thirds when closer; whole numbers above 10. */
export function nice(v: number, metric: boolean): string {
  if (metric) return v >= 100 ? String(Math.round(v / 5) * 5) : v >= 10 ? String(Math.round(v)) : String(+v.toFixed(1));
  if (v >= 10) return String(Math.round(v * 2) / 2).replace(".5", " 1/2");
  const whole = Math.floor(v);
  const f = v - whole;
  const cands: [number, string][] = [
    [0, ""],
    [1 / 8, "1/8"],
    [1 / 4, "1/4"],
    [1 / 3, "1/3"],
    [3 / 8, "3/8"],
    [1 / 2, "1/2"],
    [5 / 8, "5/8"],
    [2 / 3, "2/3"],
    [3 / 4, "3/4"],
    [7 / 8, "7/8"],
    [1, ""],
  ];
  const [val, frac] = cands.reduce((best, c) => (Math.abs(c[0] - f) < Math.abs(best[0] - f) ? c : best));
  const w = whole + (val === 1 ? 1 : 0);
  if (!w && !frac) return String(+v.toFixed(2));
  return [w || "", frac].filter(Boolean).join(" ");
}

// Scales the quantity at the start of each line by new servings ÷ old servings; lines with no leading number ("salt
// to taste") stay as they are. Metric weights and volumes round to whole units; cups and spoons to kitchen fractions.
// Checks: ×1.5 → 2 cups → 3 cups, 1 1/2 tsp → 2 1/4 tsp, 200 g → 300 g, ½ cup → 3/4 cup, 3-4 cloves → 4 1/2-6.
const def: ToolDef<string, string, Opt> = {
  id: "recipe-scaler",
  name: "Recipe Scaler",
  category: "Kitchen",
  template: "text",
  keywords: ["recipe scaler", "scale recipe", "double a recipe", "halve recipe", "change servings", "recipe converter"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Paste an ingredient list and change the number of servings: every quantity at the start of a line is scaled, with kitchen fractions for cups and spoons.",
  options: {
    defaults: { from: 4, to: 6 },
    fields: [
      { key: "from", label: "Recipe serves", type: "number", min: 0.25, max: 1000, step: 0.25 },
      { key: "to", label: "You need", type: "number", min: 0.25, max: 1000, step: 0.25 },
    ],
  },
  async run(text, o) {
    const k = num(o.to, "Servings needed", 0.25, 1000) / num(o.from, "Recipe serves", 0.25, 1000);
    if (text.length > 20000) throw new ToolError("Paste up to 20,000 characters.");
    return text
      .split("\n")
      .map((line) => {
        const m = LEAD.exec(line);
        if (!m) return line;
        const a = parseQty(m[2]!);
        const b = m[4] ? parseQty(m[4]) : null;
        if (!Number.isFinite(a) || (b !== null && !Number.isFinite(b))) return line;
        const metric = METRIC.test(m[6]!);
        const range = b === null ? "" : `${m[3] === "to" ? " to " : "-"}${nice(b * k, metric)}`;
        return `${m[1]}${nice(a * k, metric)}${range}${m[5]}${m[6]}`;
      })
      .join("\n");
  },
  examples: [
    {
      name: "4 → 6 servings",
      input: "2 cups flour\n1 1/2 tsp salt\n200 g butter\nSalt to taste",
      expect: "3 cups flour\n2 1/4 tsp salt\n300 g butter\nSalt to taste",
    },
    {
      name: "unicode fractions and ranges",
      input: "½ cup sugar\n3-4 cloves garlic",
      expect: "3/4 cup sugar\n4 1/2-6 cloves garlic",
    },
    {
      name: "edge: halve, bullets kept",
      input: "- 3 eggs\n• 250 ml milk",
      opts: { from: 4, to: 2 },
      expect: "- 1 1/2 eggs\n• 125 ml milk",
    },
    { name: "invalid: 0 servings", input: "1 cup rice", opts: { from: 0 }, error: "Recipe serves" },
  ],
};
export default def;
