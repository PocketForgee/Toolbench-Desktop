import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";

type Opt = { a: string; b: string; speed: number };

/** "205/55R16", "205/55 R 16", "205/55ZR16 91V" → width mm, aspect %, rim in. */
export function parseTire(s: string) {
  const m = /^\s*[PLT]*\s*(\d{3})\s*\/\s*(\d{2})\s*[A-Z]*\s*R?\s*(\d{2}(?:\.\d)?)/i.exec(String(s ?? ""));
  if (!m) throw new ToolError(`Write a size like 205/55R16 ("${String(s ?? "").slice(0, 20)}").`);
  const [w, ar, rim] = [+m[1]!, +m[2]!, +m[3]!];
  if (w < 100 || w > 450 || ar < 20 || ar > 95 || rim < 10 || rim > 30)
    throw new ToolError("That tire size is out of range.");
  const side = (w * ar) / 100;
  const dia = rim * 25.4 + 2 * side;
  return { w, side, dia };
}

// Diameter = rim × 25.4 + 2 × width × aspect ratio. A bigger diameter makes the speedometer read low: true speed =
// shown × new ÷ old. Checks: 205/55R16 → 631.9 mm, 503.7 revs a km; 225/45R17 → 634.3 mm, +0.38%, 100 shows as
// 100.4 km/h real.
const def = calc<Opt>({
  id: "tire-size-calculator",
  name: "Tire Size Calculator",
  category: "Travel",
  keywords: [
    "tire size calculator",
    "tyre size comparison",
    "wheel diameter",
    "speedometer error",
    "plus sizing",
    "tire sidewall",
  ],
  about:
    "Compare two tire sizes: diameter, sidewall, circumference, revolutions per km and the speedometer difference if you switch.",
  options: {
    defaults: { a: "205/55R16", b: "225/45R17", speed: 100 },
    fields: [
      { key: "a", label: "Current size", type: "text", placeholder: "205/55R16" },
      { key: "b", label: "New size", type: "text", placeholder: "225/45R17" },
      { key: "speed", label: "Speedometer shows", type: "number", min: 1, max: 400, unit: "km/h or mph" },
    ],
  },
  async run(_, o) {
    const a = parseTire(o.a);
    const b = parseTire(o.b);
    const k = b.dia / a.dia;
    const sp = Number(o.speed);
    if (!Number.isFinite(sp) || sp < 1 || sp > 400) throw new ToolError("Speed must be from 1 to 400.");
    const pct = (k - 1) * 100;
    return {
      primary: { label: "diameter change", value: `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(2)}%` },
      rows: [
        ["Diameter", `${a.dia.toFixed(1)} → ${b.dia.toFixed(1)} mm`],
        ["Sidewall", `${a.side.toFixed(1)} → ${b.side.toFixed(1)} mm`],
        ["Circumference", `${(Math.PI * a.dia).toFixed(0)} → ${(Math.PI * b.dia).toFixed(0)} mm`],
        ["Revolutions per km", `${(1e6 / (Math.PI * a.dia)).toFixed(1)} → ${(1e6 / (Math.PI * b.dia)).toFixed(1)}`],
        [`At ${sp} on the speedometer`, `you're really doing ${(sp * k).toFixed(1)}`],
      ],
      note:
        Math.abs(pct) > 3
          ? "More than 3% bigger or smaller is usually advised against: check fit and your speedometer."
          : "Within the usual ±3% for a size change.",
    };
  },
  examples: [
    {
      name: "205/55R16 → 225/45R17",
      input: null,
      expect: (o) =>
        o.primary.value === "+0.38%" &&
        row(o, "Diameter") === "631.9 → 634.3 mm" &&
        row(o, "At 100 on the speedometer") === "you're really doing 100.4",
    },
    { name: "revolutions per km", input: null, expect: (o) => row(o, "Revolutions per km")!.startsWith("503.7") },
    {
      name: "edge: smaller tire",
      input: null,
      opts: { b: "195/50R15" },
      expect: (o) => o.primary.value.startsWith("−"),
    },
    { name: "invalid: not a size", input: null, opts: { a: "big" }, error: "205/55R16" },
  ],
});
export default def;
