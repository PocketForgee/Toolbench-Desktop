import { calc, row } from "../_lib/calc";
import { est, num } from "../_lib/health";

type Opt = { w: number; reps: number; unit: string };

const PCT = [100, 95, 93, 90, 87, 85, 83, 80, 77, 75, 70, 67]; // NSCA %1RM by reps 1–12

// Epley (1985): 1RM = w × (1 + reps/30); Brzycki (1993): w × 36 / (37 − reps). Reliable up to ~10 reps.
// Cross-checks: 100 kg × 5 → Epley 116.7, Brzycki 112.5; a single is the 1RM; the table follows the NSCA chart.
const def = calc<Opt>({
  id: "one-rep-max",
  name: "One-Rep Max",
  category: "Health",
  keywords: ["one rep max", "1rm", "epley", "brzycki", "max lift", "strength calculator"],
  about:
    "Your estimated one-rep max from a set you did (weight × reps), by Epley and Brzycki, and the weight to use for 1–12 reps.",
  options: {
    defaults: { w: 100, reps: 5, unit: "kg" },
    fields: [
      { key: "w", label: "Weight lifted", type: "number", min: 1, max: 1000, step: 0.5 },
      { key: "reps", label: "Reps", type: "number", min: 1, max: 12, step: 1 },
      {
        key: "unit",
        label: "Unit",
        type: "segmented",
        choices: [
          ["kg", "kg"],
          ["lb", "lb"],
        ],
      },
    ],
  },
  async run(_, o) {
    const w = num(o.w, "Weight", 1, 1000);
    const r = num(o.reps, "Reps", 1, 12);
    const u = o.unit === "lb" ? "lb" : "kg";
    const ep = r === 1 ? w : w * (1 + r / 30);
    const br = (w * 36) / (37 - r);
    return {
      primary: { label: `one-rep max (Epley), ${u}`, value: ep.toFixed(1) },
      rows: [["Brzycki", `${br.toFixed(1)} ${u}`]],
      table: {
        caption: "Weight for reps",
        head: ["Reps", "% of 1RM", `Weight (${u})`],
        rows: PCT.map((p, i) => [String(i + 1), `${p}%`, ((ep * p) / 100).toFixed(1)]),
      },
      note: est("Epley and Brzycki equations; warm up and use a spotter for heavy singles"),
    };
  },
  examples: [
    { name: "100 kg × 5", input: null, expect: (o) => o.primary.value === "116.7" && row(o, "Brzycki") === "112.5 kg" },
    { name: "a single is the max", input: null, opts: { reps: 1 }, expect: (o) => o.primary.value === "100.0" },
    {
      name: "edge: pounds",
      input: null,
      opts: { w: 225, reps: 10, unit: "lb" },
      expect: (o) => o.primary.value === "300.0" && o.table!.rows[9]![2] === "225.0",
    },
    { name: "invalid: 20 reps", input: null, opts: { reps: 20 }, error: "Reps" },
  ],
});
export default def;
