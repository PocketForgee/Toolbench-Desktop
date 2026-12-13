import type { ToolDef } from "../../core/types";

// A studio: src/studios/notes/DailyPlanner.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "daily-planner",
  name: "Daily Planner",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/notes/DailyPlanner"),
  keywords: [
    "daily planner",
    "day planner",
    "schedule my day",
    "hourly planner",
    "top three priorities",
    "printable planner",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Plan a day: your top three priorities, an hour-by-hour schedule and notes. Saved as you go, and printable as an A4 page.",
  run: async () => null,
  examples: [
    { name: "a plan saved for today opens again from Your files", input: null },
    { name: "edge: the day can start at 5, 7 or 9 am", input: null },
    { name: "invalid: an unreadable date keeps the last good one", input: null },
  ],
};
export default def;
