import type { ToolDef } from "../../core/types";

// A studio: src/studios/diagram/Gantt.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "gantt-chart-maker",
  name: "Gantt Chart Maker",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/diagram/Gantt"),
  keywords: [
    "gantt chart",
    "project timeline",
    "project schedule",
    "task timeline",
    "milestones chart",
    "project plan",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    'Plan a project as tasks with a start date or "after" another task, a length in days and % done. The chart is drawn with months and today\'s line; save as PNG, SVG or CSV.',
  run: async () => null,
  examples: [
    { name: "a task set to start after another moves when that one grows", input: null },
    { name: "edge: 0 days draws a milestone diamond", input: null },
    { name: "invalid: a negative length is treated as 0", input: null },
  ],
};
export default def;
