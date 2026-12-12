import type { ToolDef } from "../../core/types";

// A studio: src/studios/PhaseTimer.tsx with the plan in src/studios/timer/plans.ts (tested in tests/timers.test.ts).
const def: ToolDef<null, null, Record<string, never>> = {
  id: "intermittent-fasting-timer",
  name: "Intermittent Fasting Timer",
  category: "Health",
  template: "studio",
  studio: () => import("../../studios/PhaseTimer"),
  keywords: ["intermittent fasting", "16:8", "fasting timer", "eating window", "omad", "fast tracker"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Track a fast: 12:12, 14:10, 16:8, 18:6, 20:4 or 23:1. Shows how long is left, when the fast ends and when your eating window closes, and keeps running after you close the app.",
  run: async () => null,
  examples: [
    { name: "16:8 started at 20:00: fast ends 12:00 tomorrow, eating window until 20:00", input: null },
    { name: "edge: closing and reopening the app keeps the fast running", input: null },
    { name: "edge: the day repeats: after the window a new fast starts", input: null },
  ],
};
export default def;
