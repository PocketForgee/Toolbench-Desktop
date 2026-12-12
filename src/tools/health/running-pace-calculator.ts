import { ToolError } from "../../core/types";
import { calc, row } from "../_lib/calc";
import { est } from "../_lib/health";

type Opt = { mode: string; dist: number; unit: string; time: string; pace: string };

const MI = 1.609344;
/** "1:02:03", "50:00" or "300" (seconds) → seconds. */
export function clockToSec(s: unknown, what: string) {
  const p = String(s ?? "")
    .trim()
    .split(":");
  if (p.length > 3 || p.some((x) => !/^\d+(\.\d+)?$/.test(x)))
    throw new ToolError(`${what}: write it like 50:00 or 1:02:30.`);
  const v = p.reduce((a, x) => a * 60 + Number(x), 0);
  if (!(v > 0) || v > 30 * 86400) throw new ToolError(`${what} must be more than 0.`);
  return v;
}
export function secToClock(sec: number) {
  const t = Math.round(sec);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

// Pace = time ÷ distance; 1 mile = 1.609344 km exactly. Cross-checks: 10 km in 50:00 → 5:00 a km, 8:03 a mile,
// 12.00 km/h; marathon (42.195 km) in 3:30:00 → 4:59 a km; 5:00 a km for a half marathon (21.0975 km) → 1:45:29.
const def = calc<Opt>({
  id: "running-pace-calculator",
  name: "Running Pace Calculator",
  category: "Health",
  keywords: ["running pace", "pace calculator", "min per km", "marathon pace", "race time", "speed"],
  about:
    "Pace per km and per mile from a distance and time, or the finish time for a distance at a pace, with race distances built in.",
  options: {
    defaults: { mode: "pace", dist: 10, unit: "km", time: "50:00", pace: "5:00" },
    fields: [
      {
        key: "mode",
        label: "Find",
        type: "segmented",
        choices: [
          ["pace", "Pace"],
          ["time", "Finish time"],
        ],
      },
      { key: "dist", label: "Distance", type: "number", min: 0.01, max: 1000, step: 0.001 },
      {
        key: "unit",
        label: "In",
        type: "segmented",
        choices: [
          ["km", "km"],
          ["mi", "miles"],
          ["5k", "5K"],
          ["10k", "10K"],
          ["half", "Half"],
          ["full", "Marathon"],
        ],
      },
      { key: "time", label: "Time", type: "text", placeholder: "50:00", when: (o) => o.mode !== "time" },
      { key: "pace", label: "Pace a km (mm:ss)", type: "text", placeholder: "5:00", when: (o) => o.mode === "time" },
    ],
  },
  async run(_, o) {
    const RACE: Record<string, number> = { "5k": 5, "10k": 10, half: 21.0975, full: 42.195 };
    let km: number;
    if (Object.hasOwn(RACE, o.unit)) km = RACE[o.unit]!;
    else {
      if (typeof o.dist !== "number" || !(o.dist > 0) || o.dist > 1000)
        throw new ToolError("Distance must be more than 0.");
      km = o.unit === "mi" ? o.dist * MI : o.dist;
    }
    const sec = o.mode === "time" ? clockToSec(o.pace, "Pace") * km : clockToSec(o.time, "Time");
    const perKm = sec / km;
    return {
      primary:
        o.mode === "time"
          ? { label: `for ${+km.toFixed(4)} km`, value: secToClock(sec) }
          : { label: "a km", value: secToClock(perKm) },
      rows: [
        ["Pace a km", secToClock(perKm)],
        ["Pace a mile", secToClock(perKm * MI)],
        ["Speed", `${((km / sec) * 3600).toFixed(2)} km/h · ${((km / MI / sec) * 3600).toFixed(2)} mph`],
        ["Finish time", secToClock(sec)],
      ],
      note: est("Pace = time ÷ distance"),
    };
  },
  examples: [
    {
      name: "10 km in 50:00",
      input: null,
      expect: (o) =>
        o.primary.value === "5:00" && row(o, "Pace a mile") === "8:03" && row(o, "Speed")!.startsWith("12.00 km/h"),
    },
    {
      name: "marathon in 3:30:00",
      input: null,
      opts: { unit: "full", time: "3:30:00" },
      expect: (o) => o.primary.value === "4:59",
    },
    {
      name: "half at 5:00 a km",
      input: null,
      opts: { mode: "time", unit: "half" },
      expect: (o) => o.primary.value === "1:45:29",
    },
    { name: "invalid: time text", input: null, opts: { time: "fast" }, error: "write it like" },
  ],
});
export default def;
