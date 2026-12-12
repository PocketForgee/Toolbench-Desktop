import type { ToolDef } from "../../core/types";

// A studio: src/studios/PhaseTimer.tsx with the plan in src/studios/timer/plans.ts (tested in tests/timers.test.ts).
const def: ToolDef<null, null, Record<string, never>> = {
  id: "pomodoro-timer",
  name: "Pomodoro Timer",
  category: "Utilities",
  template: "studio",
  studio: () => import("../../studios/PhaseTimer"),
  keywords: ["pomodoro", "focus timer", "tomato timer", "work timer", "study timer", "25 minute timer"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Focus sessions with short breaks and a long break after every fourth: 25/5/15 by default, all adjustable. Keeps running if you leave the tool.",
  run: async () => null,
  examples: [
    { name: "25 min focus, 5 min break, long 15 min break after the 4th session", input: null },
    { name: "edge: the cycle starts again after the long break", input: null },
    { name: "edge: settings lock while it runs; Reset to change them", input: null },
  ],
};
export default def;
