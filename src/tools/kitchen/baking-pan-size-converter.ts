import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { from: string; to: string; fw: number; fl: number; tw: number; tl: number };

/** Pan presets: [label, shape, width cm, length cm]; round pans use width as the diameter. */
const PANS: Record<string, [string, "round" | "rect", number, number]> = {
  r15: ["15 cm / 6 in round", "round", 15.24, 0],
  r20: ["20 cm / 8 in round", "round", 20.32, 0],
  r23: ["23 cm / 9 in round", "round", 22.86, 0],
  r25: ["25 cm / 10 in round", "round", 25.4, 0],
  r30: ["30 cm / 12 in round", "round", 30.48, 0],
  s20: ["20 cm / 8 in square", "rect", 20.32, 20.32],
  s23: ["23 cm / 9 in square", "rect", 22.86, 22.86],
  q913: ["23 × 33 cm / 9 × 13 in", "rect", 22.86, 33.02],
  q1015: ["25 × 38 cm / 10 × 15 in sheet", "rect", 25.4, 38.1],
  l85: ["Loaf 8½ × 4½ in (1 lb)", "rect", 11.43, 21.59],
  l95: ["Loaf 9 × 5 in (2 lb)", "rect", 12.7, 22.86],
  customr: ["Custom round", "round", 0, 0],
  customq: ["Custom rectangle", "rect", 0, 0],
};
const area = (key: string, w: number, l: number) => {
  if (!Object.hasOwn(PANS, key)) throw new ToolError("Pick a pan.");
  const [, shape, pw, pl] = PANS[key]!;
  const W = key.startsWith("custom") ? num(w, "Width", 5, 100) : pw;
  const L = key === "customq" ? num(l, "Length", 5, 100) : pl;
  return shape === "round" ? Math.PI * (W / 2) ** 2 : W * L;
};

// Scale = new pan area ÷ old pan area, at the same depth of batter. Checks: 9 in round (410.4 cm²) → 9 × 13 in
// (754.8 cm²) = ×1.84; 8 in square → 9 in square = ×1.27; two 8 in rounds hold about as much as one 9 × 13 (×0.93).
const def = calc<Opt>({
  id: "baking-pan-size-converter",
  name: "Baking Pan Size Converter",
  category: "Kitchen",
  keywords: [
    "baking pan converter",
    "cake tin size",
    "pan size substitution",
    "9x13 to round",
    "scale cake recipe",
    "tin conversion",
  ],
  about:
    "Use a different cake tin or baking pan: how much to scale the recipe so the batter is the same depth, from the two pans' areas.",
  options: {
    defaults: { from: "r23", to: "q913", fw: 20, fl: 30, tw: 20, tl: 30 },
    fields: [
      { key: "from", label: "Recipe's pan", type: "select", choices: Object.entries(PANS).map(([k, v]) => [k, v[0]]) },
      {
        key: "fw",
        label: "Its width or diameter",
        type: "number",
        min: 5,
        max: 100,
        step: 0.5,
        unit: "cm",
        when: (o) => String(o.from).startsWith("custom"),
      },
      {
        key: "fl",
        label: "Its length",
        type: "number",
        min: 5,
        max: 100,
        step: 0.5,
        unit: "cm",
        when: (o) => o.from === "customq",
      },
      { key: "to", label: "Your pan", type: "select", choices: Object.entries(PANS).map(([k, v]) => [k, v[0]]) },
      {
        key: "tw",
        label: "Its width or diameter",
        type: "number",
        min: 5,
        max: 100,
        step: 0.5,
        unit: "cm",
        when: (o) => String(o.to).startsWith("custom"),
      },
      {
        key: "tl",
        label: "Its length",
        type: "number",
        min: 5,
        max: 100,
        step: 0.5,
        unit: "cm",
        when: (o) => o.to === "customq",
      },
    ],
  },
  async run(_, o) {
    const a = area(o.from, o.fw, o.fl);
    const b = area(o.to, o.tw, o.tl);
    const k = b / a;
    return {
      primary: { label: "times the recipe", value: `×${k.toFixed(2)}` },
      rows: [
        ["Recipe's pan", `${a.toFixed(1)} cm² (${(a / 6.4516).toFixed(1)} sq in)`],
        ["Your pan", `${b.toFixed(1)} cm² (${(b / 6.4516).toFixed(1)} sq in)`],
        [
          "Baking time",
          k > 1.15
            ? "likely longer: start checking at the original time"
            : k < 0.85
              ? "likely shorter: check 10 minutes early"
              : "about the same",
        ],
      ],
      note: "Keep the oven temperature; test with a skewer. Fill pans no more than two-thirds full.",
    };
  },
  examples: [
    {
      name: "9 in round → 9 × 13",
      input: null,
      expect: (o) => o.primary.value === "×1.84" && row(o, "Recipe's pan") === "410.4 cm² (63.6 sq in)",
    },
    {
      name: "8 → 9 in square",
      input: null,
      opts: { from: "s20", to: "s23" },
      expect: (o) => o.primary.value === "×1.27",
    },
    {
      name: "edge: custom 20 cm round → 8 in round",
      input: null,
      opts: { from: "customr", fw: 20.32, to: "r20" },
      expect: (o) => o.primary.value === "×1.00" && row(o, "Baking time") === "about the same",
    },
    { name: "invalid: unknown pan", input: null, opts: { from: "wok" }, error: "Pick a pan" },
  ],
});
export default def;
