import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { v: string; i: string; r: string; p: string };

const PRE: Record<string, number> = {
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  µ: 1e-6,
  m: 1e-3,
  "": 1,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9,
};
/** "4.7k", "220m", "2.2 M", "1e-3" → number; M is mega, m is milli. */
export function siIn(s: string, what: string): number | null {
  const t = String(s ?? "")
    .trim()
    .replace(/\s*(Ω|ohms?|V|A|W)$/i, "");
  if (!t) return null;
  const m = /^(-?\d+(?:\.\d+)?(?:e-?\d+)?)\s*([pnuµmkKMG]?)$/.exec(t);
  if (!m) throw new ToolError(`${what}: write a number with an optional prefix, like 4.7k or 220m.`);
  const v = +m[1]! * PRE[m[2]!]!;
  if (!Number.isFinite(v) || v <= 0) throw new ToolError(`${what} must be more than 0.`);
  return v;
}
/** 0.0047 → "4.7 m", 4700 → "4.7 k". */
export function eng(x: number, unit: string) {
  const exp = Math.max(-12, Math.min(9, Math.floor(Math.log10(Math.abs(x)) / 3) * 3));
  const p = (
    { "-12": "p", "-9": "n", "-6": "µ", "-3": "m", "0": "", "3": "k", "6": "M", "9": "G" } as Record<string, string>
  )[String(exp)]!;
  return `${+(x / 10 ** exp).toPrecision(4)} ${p}${unit}`;
}

// V = IR, P = VI = I²R = V²/R; any two give the rest. Checks: 12 V across 4.7 kΩ → 2.553 mA, 30.64 mW;
// 5 V at 20 mA → 250 Ω, 100 mW.
const def = calc<Opt>({
  id: "ohm-s-law-calculator",
  name: "Ohm's Law Calculator",
  category: "Student",
  keywords: [
    "ohms law calculator",
    "voltage current resistance",
    "power calculator watts",
    "v ir",
    "resistor current",
    "electrical calculator",
  ],
  about:
    "Voltage, current, resistance and power from any two of them, with prefixes like 4.7k, 220m or 2M (M is mega, m is milli).",
  options: {
    defaults: { v: "12", i: "", r: "4.7k", p: "" },
    fields: [
      { key: "v", label: "Voltage (V)", type: "text", placeholder: "12" },
      { key: "i", label: "Current (A)", type: "text", placeholder: "20m" },
      { key: "r", label: "Resistance (Ω)", type: "text", placeholder: "4.7k" },
      { key: "p", label: "Power (W)", type: "text", placeholder: "0.25" },
    ],
  },
  async run(_, o) {
    let [V, I, R, P] = [siIn(o.v, "Voltage"), siIn(o.i, "Current"), siIn(o.r, "Resistance"), siIn(o.p, "Power")];
    if ([V, I, R, P].filter((x) => x !== null).length !== 2)
      throw new ToolError("Fill in exactly two of voltage, current, resistance and power.");
    if (V !== null && I !== null) [R, P] = [V / I, V * I];
    else if (V !== null && R !== null) [I, P] = [V / R, (V * V) / R];
    else if (V !== null && P !== null) [I, R] = [P / V, (V * V) / P];
    else if (I !== null && R !== null) [V, P] = [I * R, I * I * R];
    else if (I !== null && P !== null) [V, R] = [P / I, P / (I * I)];
    else [V, I] = [Math.sqrt(P! * R!), Math.sqrt(P! / R!)];
    return {
      primary: { label: "power", value: eng(P!, "W") },
      rows: [
        ["Voltage", eng(V!, "V")],
        ["Current", eng(I!, "A")],
        ["Resistance", eng(R!, "Ω")],
        ["Power", eng(P!, "W")],
      ],
      note:
        P! > 0.25 && o.p === ""
          ? "Over ¼ W: a common small resistor would overheat. Use a higher-rated one."
          : undefined,
    };
  },
  examples: [
    {
      name: "12 V across 4.7 kΩ",
      input: null,
      expect: (o) => row(o, "Current") === "2.553 mA" && o.primary.value === "30.64 mW",
    },
    {
      name: "LED: 5 V at 20 mA",
      input: null,
      opts: { v: "5", i: "20m", r: "" },
      expect: (o) => row(o, "Resistance") === "250 Ω" && o.primary.value === "100 mW",
    },
    {
      name: "edge: power and resistance",
      input: null,
      opts: { v: "", r: "8", p: "50" },
      expect: (o) => row(o, "Voltage") === "20 V" && row(o, "Current") === "2.5 A",
    },
    { name: "invalid: three given", input: null, opts: { i: "1" }, error: "exactly two" },
    { name: "invalid: nonsense", input: null, opts: { v: "twelve" }, error: "optional prefix" },
  ],
});
export default def;
