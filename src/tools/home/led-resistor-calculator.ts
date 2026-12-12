import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { vs: number; vf: number; ma: number; n: number };

const E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
const E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
/** The smallest standard value ≥ r (so the current stays at or under the target). */
export function nextStd(r: number, series: number[]) {
  const dec = 10 ** Math.floor(Math.log10(r) - 1);
  for (const k of [1, 10]) for (const s of series) if (s * dec * k >= r - 1e-9) return s * dec * k;
  return series[0]! * dec * 100;
}
const ohm = (r: number) =>
  r >= 1e6 ? `${+(r / 1e6).toFixed(2)} MΩ` : r >= 1000 ? `${+(r / 1000).toFixed(2)} kΩ` : `${+r.toFixed(1)} Ω`;

// Ohm's law across the resistor: R = (supply − forward voltage × LEDs in series) / current. Cross-checks: 5 V, a red
// LED (2.0 V) at 20 mA → 150 Ω, 0.06 W; 12 V, three white LEDs (3.2 V) in series at 20 mA → 120 Ω; 3.3 V with a
// 3.2 V LED at 10 mA → 10 Ω.
const def = calc<Opt>({
  id: "led-resistor-calculator",
  name: "LED Resistor Calculator",
  category: "Home & DIY",
  keywords: [
    "led resistor",
    "current limiting resistor",
    "led series resistor",
    "resistor for led",
    "ohms law led",
    "forward voltage",
  ],
  about:
    "The series resistor for one LED or a string of LEDs: exact value, the nearest standard E12 and E24 values and the power it must handle.",
  options: {
    defaults: { vs: 5, vf: 2, ma: 20, n: 1 },
    fields: [
      { key: "vs", label: "Supply voltage", type: "number", min: 0.5, max: 1000, step: 0.1, unit: "V" },
      {
        key: "vf",
        label: "LED forward voltage (red 2.0, green 2.1, blue/white 3.2)",
        type: "number",
        min: 0.5,
        max: 50,
        step: 0.1,
        unit: "V",
      },
      { key: "ma", label: "LED current", type: "number", min: 0.1, max: 3000, step: 0.1, unit: "mA" },
      { key: "n", label: "LEDs in series", type: "number", min: 1, max: 100, step: 1 },
    ],
  },
  async run(_, o) {
    const left = num(o.vs, "Supply", 0.5, 1000) - num(o.vf, "Forward voltage", 0.5, 50) * num(o.n, "LEDs", 1, 100);
    if (left <= 0) throw new ToolError("The supply isn't high enough for these LEDs in series.");
    const i = num(o.ma, "Current", 0.1, 3000) / 1000;
    const r = left / i;
    const e12 = nextStd(r, E12);
    const p = i * i * e12;
    return {
      primary: { label: "resistor", value: ohm(r) },
      rows: [
        ["Nearest E12 (at or above)", ohm(e12)],
        ["Nearest E24 (at or above)", ohm(nextStd(r, E24))],
        ["Power in the resistor", `${(i * i * r).toFixed(3)} W`],
        [
          "Use a resistor rated",
          p <= 0.125
            ? "⅛ W or more"
            : p <= 0.25
              ? "¼ W or more"
              : p <= 0.5
                ? "½ W or more"
                : `${Math.ceil(p * 2)} W or more`,
        ],
      ],
      note: "Ohm's law, R = (V supply − V forward × n) / I; pick a rating at least twice the power.",
    };
  },
  examples: [
    {
      name: "5 V, red LED, 20 mA",
      input: null,
      expect: (o) => o.primary.value === "150 Ω" && row(o, "Power in the resistor") === "0.060 W",
    },
    {
      name: "12 V, three white LEDs",
      input: null,
      opts: { vs: 12, vf: 3.2, n: 3 },
      expect: (o) => o.primary.value === "120 Ω" && row(o, "Nearest E12 (at or above)") === "120 Ω",
    },
    {
      name: "edge: rounds up to a standard value",
      input: null,
      opts: { vs: 9, vf: 2, ma: 20 },
      expect: (o) =>
        o.primary.value === "350 Ω" &&
        row(o, "Nearest E12 (at or above)") === "390 Ω" &&
        row(o, "Nearest E24 (at or above)") === "360 Ω",
    },
    { name: "invalid: supply too low", input: null, opts: { vs: 3, vf: 3.2 }, error: "isn't high enough" },
  ],
});
export default def;
