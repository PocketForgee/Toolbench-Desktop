import type { ToolDef } from "../../core/types";

// A studio: src/studios/notes/Journal.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "journal",
  name: "Journal",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/notes/Journal"),
  keywords: ["journal", "diary", "daily journal", "private diary", "mood journal", "gratitude journal"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "A private diary: one entry a day with a mood and a writing prompt. Entries save as you type, stay on this device, and can be saved as text or PDF.",
  run: async () => null,
  examples: [
    { name: "an entry written today is listed by its date", input: null },
    { name: "edge: changing the date keeps the text", input: null },
    { name: "invalid: an empty entry can't be saved as PDF", input: null },
  ],
};
export default def;
