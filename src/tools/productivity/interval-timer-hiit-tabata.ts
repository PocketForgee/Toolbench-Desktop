import type { ToolDef } from "../../core/types";

// A studio: src/studios/PhaseTimer.tsx with the plan in src/studios/timer/plans.ts (tested in tests/timers.test.ts).
const def: ToolDef<null, null, Record<string, never>> = {
  id: "interval-timer-hiit-tabata",
  name: "Interval Timer (HIIT/Tabata)",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/PhaseTimer"),
  keywords: ["tabata timer", "hiit timer", "interval timer", "emom", "workout timer", "round timer"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Work and rest intervals with a 10-second get-ready, a beep at every switch and round counts: Tabata 20/10 × 8, HIIT 40/20 × 10, EMOM or your own.",
  run: async () => null,
  examples: [
    { name: "Tabata: 10 s ready, 8 rounds of 20 s work and 10 s rest, 4:10 in all", input: null },
    { name: "EMOM: 10 one-minute rounds with no rest phase", input: null },
    { name: "edge: custom 45/15 × 12", input: null },
  ],
};
export default def;
