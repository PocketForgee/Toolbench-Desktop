import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { mode: string; value: number; ka: number };

// At 25 °C, Kw = 1e−14 so pH + pOH = 14. Weak acid: [H+] = (−Ka + √(Ka² + 4·Ka·C)) ÷ 2 (no 5% shortcut).
// Checks: [H+] 1e−3 → pH 3; 0.1 M acetic acid (Ka 1.8e−5) → pH 2.87; 0.01 M NaOH → pH 12.
const def = calc<Opt>({
  id: "ph-calculator",
  name: "pH Calculator",
  category: "Student",
  keywords: ["ph calculator", "poh", "hydrogen ion concentration", "weak acid ph", "strong base ph", "ka ph"],
  about:
    "pH, pOH, [H⁺] and [OH⁻] from any one of them, or the pH of a strong acid, strong base or weak acid (with its Ka) at a given concentration, at 25 °C.",
  options: {
    defaults: { mode: "weak", value: 0.1, ka: 1.8e-5 },
    fields: [
      {
        key: "mode",
        label: "From",
        type: "select",
        choices: [
          ["h", "[H⁺] (mol/L)"],
          ["oh", "[OH⁻] (mol/L)"],
          ["ph", "pH"],
          ["poh", "pOH"],
          ["acid", "Strong acid, mol/L"],
          ["base", "Strong base, mol/L"],
          ["weak", "Weak acid, mol/L"],
        ],
      },
      { key: "value", label: "Value", type: "number", min: 0, max: 20 },
      { key: "ka", label: "Ka of the acid", type: "number", min: 1e-14, max: 100, when: (o) => o.mode === "weak" },
    ],
  },
  async run(_, o) {
    const v = num(o.value, "Value", 0, 20);
    let h: number;
    if (o.mode === "ph" || o.mode === "poh") {
      if (v > 14) throw new ToolError("pH and pOH run from 0 to 14 here.");
      h = o.mode === "ph" ? 10 ** -v : 10 ** -(14 - v);
    } else {
      if (v <= 0) throw new ToolError("A concentration must be above 0.");
      if (o.mode === "h" || o.mode === "acid") h = v;
      else if (o.mode === "oh" || o.mode === "base") h = 1e-14 / v;
      else if (o.mode === "weak") {
        const ka = num(o.ka, "Ka", 1e-14, 100);
        h = (-ka + Math.sqrt(ka * ka + 4 * ka * v)) / 2;
      } else throw new ToolError("Pick what you know.");
    }
    const pH = -Math.log10(h);
    return {
      primary: { label: "pH", value: pH.toFixed(2) },
      rows: [
        ["pOH", (14 - pH).toFixed(2)],
        ["[H⁺]", `${h.toExponential(3)} mol/L`],
        ["[OH⁻]", `${(1e-14 / h).toExponential(3)} mol/L`],
        ["Solution", pH < 6.995 ? "acidic" : pH > 7.005 ? "basic (alkaline)" : "neutral"],
        ...(o.mode === "weak" ? ([["Ionised", `${((h / v) * 100).toFixed(2)}%`]] as [string, string][]) : []),
      ],
      note: "At 25 °C. Very dilute acids and bases (below about 1e−6 M) also feel water's own ions, which this leaves out.",
    };
  },
  examples: [
    {
      name: "acetic acid 0.1 M",
      input: null,
      expect: (o) => o.primary.value === "2.88" && row(o, "Ionised") === "1.33%",
    },
    {
      name: "from [H+]",
      input: null,
      opts: { mode: "h", value: 0.001 },
      expect: (o) => o.primary.value === "3.00" && row(o, "Solution") === "acidic",
    },
    {
      name: "edge: strong base",
      input: null,
      opts: { mode: "base", value: 0.01 },
      expect: (o) => o.primary.value === "12.00" && row(o, "pOH") === "2.00",
    },
    { name: "invalid: zero concentration", input: null, opts: { mode: "acid", value: 0 }, error: "above 0" },
  ],
});
export default def;
