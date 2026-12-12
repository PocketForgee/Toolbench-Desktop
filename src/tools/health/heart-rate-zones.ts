import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { est, num } from "../_lib/health";

type Opt = { age: number; rest: number; method: string };

const ZONES: [string, number, number][] = [
  ["Zone 1 · very light", 50, 60],
  ["Zone 2 · light (fat burn)", 60, 70],
  ["Zone 3 · moderate (aerobic)", 70, 80],
  ["Zone 4 · hard (threshold)", 80, 90],
  ["Zone 5 · maximum", 90, 100],
];

// Max HR: Fox 220 − age, or Tanaka (2001) 208 − 0.7 × age. With a resting rate the zones use the Karvonen heart-rate
// reserve: rest + % × (max − rest); without one, % of max. Cross-checks: age 30 → Fox 190, Tanaka 187; Karvonen with
// rest 60: zone 2 = 138–151; zone 1 of max 190 = 95–114.
const def = calc<Opt>({
  id: "heart-rate-zones",
  name: "Heart Rate Zones",
  category: "Health",
  keywords: ["heart rate zones", "max heart rate", "karvonen", "training zones", "zone 2", "target heart rate"],
  about:
    "Your five heart-rate training zones from age, using max heart rate (Fox or Tanaka) and, with a resting rate, the Karvonen reserve method.",
  options: {
    defaults: { age: 30, rest: 0, method: "fox" },
    fields: [
      { key: "age", label: "Age", type: "number", min: 10, max: 100, step: 1 },
      { key: "rest", label: "Resting heart rate (0 = skip)", type: "number", min: 0, max: 120, step: 1, unit: "bpm" },
      {
        key: "method",
        label: "Max heart rate",
        type: "segmented",
        choices: [
          ["fox", "220 − age"],
          ["tanaka", "208 − 0.7 × age"],
        ],
      },
    ],
  },
  async run(_, o) {
    const age = num(o.age, "Age", 10, 100);
    const rest = num(o.rest, "Resting heart rate", 0, 120);
    if (o.method !== "fox" && o.method !== "tanaka") throw new ToolError("Pick a max heart rate formula.");
    const max = Math.round(o.method === "fox" ? 220 - age : 208 - 0.7 * age);
    if (rest && rest >= max - 20) throw new ToolError("The resting rate is too close to the maximum.");
    const at = (p: number) => Math.round(rest ? rest + (p / 100) * (max - rest) : (p / 100) * max);
    return {
      primary: { label: "max heart rate (bpm)", value: String(max) },
      rows: ZONES.map(([n, lo, hi]) => [`${n} (${lo}–${hi}%)`, `${at(lo)}–${at(hi)} bpm`] as [string, string]),
      note: est(
        `${o.method === "fox" ? "Fox 220 − age" : "Tanaka 208 − 0.7 × age"}${rest ? ", Karvonen heart-rate reserve" : ", % of max"}; a lab test or a field test is more accurate`,
      ),
    };
  },
  examples: [
    {
      name: "age 30",
      input: null,
      expect: (o) => o.primary.value === "190" && row(o, "Zone 1 · very light (50–60%)") === "95–114 bpm",
    },
    {
      name: "Karvonen, rest 60",
      input: null,
      opts: { rest: 60 },
      expect: (o) => row(o, "Zone 2 · light (fat burn) (60–70%)") === "138–151 bpm",
    },
    { name: "edge: Tanaka", input: null, opts: { method: "tanaka" }, expect: (o) => o.primary.value === "187" },
    { name: "invalid: rest near max", input: null, opts: { rest: 119, age: 100 }, error: "too close" },
  ],
});
export default def;
