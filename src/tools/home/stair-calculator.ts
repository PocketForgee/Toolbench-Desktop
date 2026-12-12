import { calc, num, row } from "../_lib/calc";

type Opt = { rise: number; maxR: number; goal: number; nosing: number };

// Risers = total rise ÷ the largest riser allowed, rounded up; tread from the comfort rule 2R + T ≈ 63 cm (Blondel,
// 60–65); run = (risers − 1) × tread; stringer = √(run² + rise²). Codes: IRC riser ≤ 19.7 cm (7¾ in), tread ≥ 25.4 cm
// (10 in); UK Part K private stairs riser ≤ 22 cm, pitch ≤ 42°. Cross-checks: rise 270 cm, max riser 18 → 15 risers of
// 18.0 cm, 27 cm treads, run 378 cm, stringer 464.5 cm, 35.5°.
const def = calc<Opt>({
  id: "stair-calculator",
  name: "Stair Calculator",
  category: "Home & DIY",
  keywords: ["stair calculator", "riser height", "tread depth", "stringer length", "staircase", "steps"],
  about:
    "Lay out a straight staircase from the floor-to-floor height: risers, riser height, tread depth, total run, stringer length and angle, checked against common codes.",
  options: {
    defaults: { rise: 270, maxR: 18, goal: 63, nosing: 0 },
    fields: [
      { key: "rise", label: "Floor to floor height", type: "number", min: 20, max: 2000, step: 0.5, unit: "cm" },
      { key: "maxR", label: "Highest riser you want", type: "number", min: 10, max: 25, step: 0.5, unit: "cm" },
      { key: "goal", label: "2 × riser + tread", type: "number", min: 55, max: 70, step: 0.5, unit: "cm" },
      { key: "nosing", label: "Nosing overhang", type: "number", min: 0, max: 5, step: 0.5, unit: "cm" },
    ],
  },
  async run(_, o) {
    const rise = num(o.rise, "Height", 20, 2000);
    const n = Math.ceil(rise / num(o.maxR, "Riser", 10, 25) - 1e-9);
    const r = rise / n;
    const t = num(o.goal, "2R + T", 55, 70) - 2 * r;
    const run = (n - 1) * t;
    const ang = (Math.atan2(rise, run) * 180) / Math.PI;
    const checks = [
      r <= 19.7 ? "" : "riser over 19.7 cm (IRC)",
      t >= 25.4 ? "" : "tread under 25.4 cm (IRC)",
      ang <= 42 ? "" : "steeper than 42° (UK)",
    ].filter(Boolean);
    return {
      primary: { label: "risers", value: String(n) },
      rows: [
        ["Riser height", `${r.toFixed(1)} cm`],
        ["Treads", String(n - 1)],
        ["Tread depth", `${t.toFixed(1)} cm${num(o.nosing, "Nosing", 0, 5) ? ` + ${o.nosing} cm nosing` : ""}`],
        ["Total run", `${run.toFixed(1)} cm`],
        ["Stringer length", `${Math.hypot(run, rise).toFixed(1)} cm`],
        ["Angle", `${ang.toFixed(1)}°`],
        ["Codes", checks.length ? checks.join("; ") : "within IRC and UK private-stair limits"],
      ],
      note: "Check your local building code; headroom of 2 m (6 ft 8 in) above the line of the nosings is also required.",
    };
  },
  examples: [
    {
      name: "270 cm, risers up to 18 cm",
      input: null,
      expect: (o) =>
        o.primary.value === "15" &&
        row(o, "Riser height") === "18.0 cm" &&
        row(o, "Total run") === "378.0 cm" &&
        row(o, "Stringer length") === "464.5 cm" &&
        row(o, "Angle") === "35.5°",
    },
    {
      name: "edge: steep stairs flagged",
      input: null,
      opts: { maxR: 22, goal: 60 },
      expect: (o) => row(o, "Codes")!.includes("riser over 19.7 cm"),
    },
    {
      name: "edge: one step",
      input: null,
      opts: { rise: 20, maxR: 20 },
      expect: (o) => o.primary.value === "1" && row(o, "Treads") === "0",
    },
    { name: "invalid: 0 height", input: null, opts: { rise: 0 }, error: "Height" },
  ],
});
export default def;
