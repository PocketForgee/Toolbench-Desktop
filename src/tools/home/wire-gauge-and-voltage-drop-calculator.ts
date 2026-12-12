import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { size: string; metal: string; len: number; amps: number; volts: number; phase: string };

const MM2 = [1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240];
/** AWG n → mm²: d = 0.127 mm × 92^((36 − n)/39). */
export const awgMm2 = (n: number) => (Math.PI / 4) * (0.127 * 92 ** ((36 - n) / 39)) ** 2;
const RHO = { cu: 0.0172, al: 0.0282 }; // Ω·mm²/m at 20 °C (IEC 60228 copper 0.017241)

// Drop = k × length × current × ρ / area, k = 2 single phase (out and back), √3 three phase (line to line).
// Cross-checks: 2.5 mm² copper, 20 m, 16 A, 230 V → 4.40 V, 1.91%; AWG 12 = 3.31 mm²; aluminium drops 1.64× copper.
const def = calc<Opt>({
  id: "wire-gauge-and-voltage-drop-calculator",
  name: "Wire Gauge & Voltage Drop Calculator",
  category: "Home & DIY",
  keywords: ["voltage drop", "wire gauge", "cable size", "awg to mm2", "cable length", "wire size calculator"],
  about:
    "Voltage drop on a copper or aluminium cable from its size (mm² or AWG), length and current, and the smallest size that keeps the drop under 3%.",
  options: {
    defaults: { size: "2.5", metal: "cu", len: 20, amps: 16, volts: 230, phase: "1" },
    fields: [
      {
        key: "size",
        label: "Cable size",
        type: "select",
        choices: [
          ...MM2.map((m) => [String(m), `${m} mm²`] as [string, string]),
          ...[14, 12, 10, 8, 6, 4, 2].map(
            (a) => [`awg${a}`, `AWG ${a} (${awgMm2(a).toFixed(2)} mm²)`] as [string, string],
          ),
        ],
      },
      {
        key: "metal",
        label: "Conductor",
        type: "segmented",
        choices: [
          ["cu", "Copper"],
          ["al", "Aluminium"],
        ],
      },
      { key: "len", label: "Cable run, one way", type: "number", min: 0.1, max: 10000, step: 0.1, unit: "m" },
      { key: "amps", label: "Current", type: "number", min: 0.01, max: 2000, step: 0.1, unit: "A" },
      { key: "volts", label: "Supply voltage", type: "number", min: 1, max: 1000, step: 1, unit: "V" },
      {
        key: "phase",
        label: "Supply",
        type: "segmented",
        choices: [
          ["1", "Single phase / DC"],
          ["3", "Three phase"],
        ],
      },
    ],
  },
  async run(_, o) {
    const m = /^awg(\d+)$/.exec(String(o.size));
    const area = m ? awgMm2(Number(m[1])) : Number(o.size);
    if (!(area > 0) || (!m && !MM2.includes(area))) throw new ToolError("Pick a cable size.");
    if (o.metal !== "cu" && o.metal !== "al") throw new ToolError("Pick copper or aluminium.");
    const k = o.phase === "3" ? Math.sqrt(3) : 2;
    const kli = k * num(o.len, "Length", 0.1, 10000) * num(o.amps, "Current", 0.01, 2000) * RHO[o.metal];
    const v = num(o.volts, "Voltage", 1, 1000);
    const drop = kli / area;
    const ok = MM2.find((s) => kli / s / v <= 0.03);
    return {
      primary: { label: "volts lost", value: drop.toFixed(2) },
      rows: [
        ["Drop", `${((drop / v) * 100).toFixed(2)}%`],
        ["Volts at the load", (v - drop).toFixed(1)],
        [
          "Power lost in the cable",
          `${(drop * num(o.amps, "Current", 0.01, 2000) * (o.phase === "3" ? Math.sqrt(3) / 2 : 1)).toFixed(1)} W`,
        ],
        ["Smallest size for ≤ 3%", ok ? `${ok} mm²` : "over 240 mm²: shorten the run or raise the voltage"],
      ],
      note: "Voltage drop only: the cable must also be rated for the current and installation method in your wiring code (IEC 60364, NEC).",
    };
  },
  examples: [
    {
      name: "2.5 mm², 20 m, 16 A at 230 V",
      input: null,
      expect: (o) =>
        o.primary.value === "4.40" && row(o, "Drop") === "1.91%" && row(o, "Smallest size for ≤ 3%") === "2.5 mm²",
    },
    { name: "AWG 12 copper", input: null, opts: { size: "awg12" }, expect: (o) => o.primary.value === "3.33" },
    {
      name: "edge: aluminium drops more",
      input: null,
      opts: { metal: "al" },
      expect: (o) => o.primary.value === "7.22",
    },
    { name: "invalid: odd size", input: null, opts: { size: "3" }, error: "cable size" },
  ],
});
export default def;
