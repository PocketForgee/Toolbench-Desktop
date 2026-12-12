import type { ToolDef } from "../../core/types";

// A studio: src/studios/PhaseTimer.tsx with the plan in src/studios/timer/plans.ts (tested in tests/timers.test.ts).
const def: ToolDef<null, null, Record<string, never>> = {
  id: "eye-rest-timer-20-20-20",
  name: "Eye Rest Timer (20-20-20)",
  category: "Health",
  template: "studio",
  studio: () => import("../../studios/PhaseTimer"),
  keywords: ["20-20-20 rule", "eye strain", "eye rest", "screen break", "computer vision syndrome", "break reminder"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "The 20-20-20 rule: every 20 minutes of screen time, look at something 20 feet (6 m) away for 20 seconds. A sound and a buzz tell you when.",
  run: async () => null,
  examples: [
    { name: "20 minutes of screen time, then a 20-second look away, repeating", input: null },
    { name: "edge: a custom 30 minutes and 30 seconds", input: null },
    { name: "edge: pausing keeps your place", input: null },
  ],
};
export default def;
