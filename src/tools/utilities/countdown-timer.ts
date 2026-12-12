import type { ToolDef } from "../../core/types";

// A studio: src/studios/PhaseTimer.tsx with the plan in src/studios/timer/plans.ts (tested in tests/timers.test.ts).
const def: ToolDef<null, null, Record<string, never>> = {
  id: "countdown-timer",
  name: "Countdown Timer",
  category: "Utilities",
  template: "studio",
  studio: () => import("../../studios/PhaseTimer"),
  keywords: ["countdown timer", "kitchen timer", "timer", "minute timer", "alarm timer", "egg timer"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "A countdown from any hours, minutes and seconds with a sound and a buzz at zero. Keeps time even if you leave the tool.",
  run: async () => null,
  examples: [
    { name: "5 minutes counts down to 0:00, then beeps", input: null },
    { name: "edge: 1 h 30 min shows as 1:30:00", input: null },
    { name: "edge: pause and resume carry on from the same second", input: null },
  ],
};
export default def;
