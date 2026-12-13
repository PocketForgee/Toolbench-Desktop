import type { ToolDef } from "../../core/types";

// A studio: src/studios/diagram/Kanban.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "kanban-board",
  name: "Kanban Board",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/diagram/Kanban"),
  keywords: [
    "kanban board",
    "task board",
    "trello style board",
    "to do doing done",
    "project board",
    "sticky note board",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Boards of columns and cards: add cards, colour them, and move them between columns as work moves along. Saved on this device as you go; save as Markdown to share.",
  run: async () => null,
  examples: [
    { name: "a card moved to Done stays there after a restart", input: null },
    { name: "edge: deleting a full column asks first and undo brings it back", input: null },
    { name: "invalid: an empty card isn't added", input: null },
  ],
};
export default def;
