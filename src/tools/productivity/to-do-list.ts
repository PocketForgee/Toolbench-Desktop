import type { ToolDef } from "../../core/types";

// A studio: src/studios/notes/Lists.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "to-do-list",
  name: "To-Do List",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/notes/Lists"),
  keywords: ["to do list", "todo", "task list", "tasks", "due dates", "things to do"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Lists of tasks with due dates: tick them off, filter what's left, reorder and clear the done ones. Overdue tasks show in red. Saved on this device as you go.",
  run: async () => null,
  examples: [
    { name: "a ticked task stays ticked after a restart", input: null },
    { name: "edge: pasting several lines adds one task each", input: null },
    { name: "invalid: an empty task isn't added", input: null },
  ],
};
export default def;
