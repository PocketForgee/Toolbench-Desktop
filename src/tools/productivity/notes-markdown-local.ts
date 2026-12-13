import type { ToolDef } from "../../core/types";

// A studio: src/studios/notes/Notes.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "notes-markdown-local",
  name: "Notes (Markdown, local)",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/notes/Notes"),
  keywords: ["notes", "notepad", "markdown notes", "private notes", "offline notes", "note taking"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Write notes in Markdown with a live preview. Every note saves itself as you type, stays on this device, and can be copied or saved as a .md file.",
  run: async () => null,
  examples: [
    { name: "a note saved 0.5 s after typing is there after the app is killed", input: null },
    { name: "edge: undo brings back deleted text", input: null },
    { name: "invalid: an import that isn't a note export is refused", input: null },
  ],
};
export default def;
