import { ToolError } from "../../core/types";
import { calc } from "../_lib/calc";
import { est, num } from "../_lib/health";

type Opt = { mode: string; at: string; fall: number };

const hm = (m: number) => {
  const t = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

// A sleep cycle is about 90 minutes; waking between cycles feels easier. Bedtimes = wake time − n × 90 min − time to
// fall asleep (default 15). Cross-checks: wake 07:00 → 6 cycles 21:45, 5 cycles 23:15, 4 cycles 00:45; sleep at 23:00
// → wake 06:45 (5 cycles), 08:15 (6 cycles).
const def = calc<Opt>({
  id: "sleep-cycle-calculator",
  name: "Sleep Cycle Calculator",
  category: "Health",
  keywords: [
    "sleep cycle",
    "when to sleep",
    "bedtime calculator",
    "wake up time",
    "90 minute cycles",
    "sleep calculator",
  ],
  about: "When to go to bed to wake between 90-minute sleep cycles, or when to wake if you go to bed now.",
  options: {
    defaults: { mode: "wake", at: "07:00", fall: 15 },
    fields: [
      {
        key: "mode",
        label: "I know when I",
        type: "segmented",
        choices: [
          ["wake", "Wake up"],
          ["sleep", "Go to bed"],
        ],
      },
      { key: "at", label: "At", type: "time" },
      { key: "fall", label: "Time to fall asleep", type: "number", min: 0, max: 90, step: 5, unit: "min" },
    ],
  },
  async run(_, o) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(o.at ?? ""));
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new ToolError("Enter a time like 07:00.");
    const t = Number(m[1]) * 60 + Number(m[2]);
    const fall = num(o.fall, "Time to fall asleep", 0, 90);
    const cycles = [6, 5, 4, 3];
    const times = cycles.map((n) => (o.mode === "sleep" ? t + fall + n * 90 : t - fall - n * 90));
    const label = o.mode === "sleep" ? "Wake at" : "Go to bed at";
    return {
      primary: {
        label: o.mode === "sleep" ? "wake up at (5 cycles, 7½ h)" : "go to bed at (6 cycles, 9 h)",
        value: hm(times[o.mode === "sleep" ? 1 : 0]!),
      },
      rows: cycles.map(
        (n, i) => [`${label}, ${n} cycles (${(n * 1.5).toString()} h)`, hm(times[i]!)] as [string, string],
      ),
      note: est("90-minute cycles plus the time it takes you to fall asleep; real cycles run 70–120 minutes"),
    };
  },
  examples: [
    {
      name: "wake at 07:00",
      input: null,
      expect: (o) => o.primary.value === "21:45" && o.rows![1]![1] === "23:15" && o.rows![2]![1] === "00:45",
    },
    {
      name: "bed at 23:00",
      input: null,
      opts: { mode: "sleep", at: "23:00" },
      expect: (o) => o.primary.value === "06:45" && o.rows![0]![1] === "08:15",
    },
    {
      name: "edge: asleep at once",
      input: null,
      opts: { fall: 0, at: "06:00" },
      expect: (o) => o.primary.value === "21:00",
    },
    { name: "invalid: 25:00", input: null, opts: { at: "25:00" }, error: "time like" },
  ],
});
export default def;
