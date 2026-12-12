import type { ToolDef } from "../../core/types";

// A studio: src/studios/PhaseTimer.tsx with the plan in src/studios/timer/plans.ts (tested in tests/timers.test.ts).
const def: ToolDef<null, null, Record<string, never>> = {
  id: "breathing-exercise-box-4-7-8",
  name: "Breathing Exercise (Box/4-7-8)",
  category: "Health",
  template: "studio",
  studio: () => import("../../studios/PhaseTimer"),
  keywords: [
    "box breathing",
    "4-7-8 breathing",
    "breathing exercise",
    "calm down",
    "anxiety breathing",
    "paced breathing",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Paced breathing with a circle that grows as you breathe in and shrinks as you breathe out: box 4-4-4-4, 4-7-8, coherent 5-5 or a longer out-breath.",
  run: async () => null,
  examples: [
    { name: "box: 3 s get ready, then breathe in 4, hold 4, out 4, hold 4, for 4 rounds", input: null },
    { name: "4-7-8: in 4, hold 7, out 8 (19 s a round), no second hold", input: null },
    { name: "edge: leaving and coming back shows the right phase, timed by the clock", input: null },
  ],
};
export default def;
