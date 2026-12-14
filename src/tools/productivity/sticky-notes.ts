import type { ToolDef } from "../../core/types";

// Windows only. A studio: src/studios/desk/StickyNotes.tsx; the work is in src-tauri/src/desktop.rs.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "sticky-notes",
  name: "Sticky Notes",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/desk/StickyNotes"),
  keywords: ["sticky notes", "desktop notes", "post it", "notes on top", "always on top note", "quick note"],
  io: { in: "none", out: "none" },
  platforms: ["windows"],
  about:
    "Colourful notes saved on this PC. Pop any note out into its own small window that stays on top of everything else.",
  run: async () => null,
  examples: [
    { name: "a new note is saved as you type", input: null },
    { name: "edge: a popped-out note stays on top", input: null },
    { name: "invalid: deleting a note with text asks first", input: null },
  ],
};
export default def;
