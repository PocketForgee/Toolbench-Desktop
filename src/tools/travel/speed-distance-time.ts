import { ToolError } from "../../core/types";
import { calc, num, row } from "../_lib/calc";

type Opt = { find: string; unit: string; speed: number; dist: number; time: string };

/** "2:30" (h:mm), "1:05:30" (h:mm:ss) or "2.5" (hours) → hours. */
export function hoursIn(s: unknown) {
  const t = String(s ?? "").trim();
  let m = /^(\d+):([0-5]\d)(?::([0-5]\d(?:\.\d+)?))?$/.exec(t);
  if (m) return +m[1]! + +m[2]! / 60 + (m[3] ? +m[3] / 3600 : 0);
  m = /^\d+(?:\.\d+)?$/.exec(t);
  if (m) return +t;
  throw new ToolError(`Write the time as h:mm, h:mm:ss or hours ("${t.slice(0, 12)}").`);
}
const clock = (h: number) => {
  const s = Math.round(h * 3600);
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

// Speed = distance ÷ time; distance = speed × time; time = distance ÷ speed. Checks: 150 km in 2:30 → 60.00 km/h;
// 65 mph for 3:15 → 211.25 miles; 300 km at 80 km/h → 3:45:00.
const def = calc<Opt>({
  id: "speed-distance-time",
  name: "Speed / Distance / Time",
  category: "Travel",
  keywords: [
    "speed distance time",
    "average speed",
    "travel time calculator",
    "how long to drive",
    "distance from speed",
    "eta",
  ],
  about: "Find speed, distance or travel time from the other two, in km or miles, with times as h:mm:ss.",
  options: {
    defaults: { find: "speed", unit: "km", speed: 80, dist: 150, time: "2:30" },
    fields: [
      {
        key: "find",
        label: "Find",
        type: "segmented",
        choices: [
          ["speed", "Speed"],
          ["dist", "Distance"],
          ["time", "Time"],
        ],
      },
      {
        key: "unit",
        label: "Units",
        type: "segmented",
        choices: [
          ["km", "km, km/h"],
          ["mi", "miles, mph"],
        ],
      },
      { key: "speed", label: "Speed", type: "number", min: 0.01, max: 100000, when: (o) => o.find !== "speed" },
      { key: "dist", label: "Distance", type: "number", min: 0.01, max: 1e7, when: (o) => o.find !== "dist" },
      { key: "time", label: "Time (h:mm or hours)", type: "text", when: (o) => o.find !== "time" },
    ],
  },
  async run(_, o) {
    const [du, su] = o.unit === "mi" ? ["miles", "mph"] : ["km", "km/h"];
    let speed: number;
    let dist: number;
    let h: number;
    if (o.find === "speed") {
      dist = num(o.dist, "Distance", 0.01, 1e7);
      h = hoursIn(o.time);
      if (h <= 0) throw new ToolError("Time must be more than 0.");
      speed = dist / h;
    } else if (o.find === "dist") {
      speed = num(o.speed, "Speed", 0.01, 100000);
      h = hoursIn(o.time);
      dist = speed * h;
    } else if (o.find === "time") {
      speed = num(o.speed, "Speed", 0.01, 100000);
      dist = num(o.dist, "Distance", 0.01, 1e7);
      h = dist / speed;
    } else throw new ToolError("Pick what to find.");
    const shown = { speed: `${speed.toFixed(2)} ${su}`, dist: `${dist.toFixed(2)} ${du}`, time: clock(h) };
    return {
      primary: { label: o.find === "dist" ? "distance" : o.find, value: shown[o.find as "speed"] },
      rows: [
        ["Speed", shown.speed],
        ["Distance", shown.dist],
        ["Time", shown.time],
        [
          "Pace",
          `${Math.floor(Math.round(3600 / speed) / 60)}:${String(Math.round(3600 / speed) % 60).padStart(2, "0")} min per ${du === "km" ? "km" : "mile"}`,
        ],
      ],
    };
  },
  examples: [
    {
      name: "150 km in 2:30",
      input: null,
      expect: (o) => o.primary.value === "60.00 km/h" && row(o, "Pace") === "1:00 min per km",
    },
    {
      name: "65 mph for 3:15",
      input: null,
      opts: { find: "dist", unit: "mi", speed: 65, time: "3:15" },
      expect: (o) => o.primary.value === "211.25 miles",
    },
    {
      name: "edge: 300 km at 80",
      input: null,
      opts: { find: "time", speed: 80, dist: 300 },
      expect: (o) => o.primary.value === "3:45:00",
    },
    { name: "invalid: bad time", input: null, opts: { time: "soon" }, error: "h:mm" },
  ],
});
export default def;
