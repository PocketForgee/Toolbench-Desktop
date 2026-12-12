import type { ToolDef } from "../../core/types";

// A studio: src/studios/Stopwatch.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "stopwatch",
  name: "Stopwatch",
  category: "Utilities",
  template: "studio",
  studio: () => import("../../studios/Stopwatch"),
  keywords: ["stopwatch", "lap timer", "split times", "timer", "chronometer", "time a run"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A stopwatch to the hundredth with laps, the fastest and slowest marked, and laps you can copy. Keeps counting if you leave the tool.",
  run: async () => null,
  examples: [
    { name: "Start, Lap twice, Stop: two laps with their times and running totals", input: null },
    { name: "edge: past an hour it shows 1:02:03.45", input: null },
    { name: "edge: leave the tool and come back: still counting", input: null },
  ],
};
export default def;
