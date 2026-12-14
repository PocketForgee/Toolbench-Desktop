import type { ToolDef } from "../../core/types";

// Windows only. A studio: src/studios/desk/Organizer.tsx; the work is in src-tauri/src/desktop.rs.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "bulk-file-organizer",
  name: "Bulk File Organizer",
  category: "Files",
  template: "studio",
  studio: () => import("../../studios/desk/Organizer"),
  keywords: [
    "organize files",
    "sort files",
    "tidy downloads",
    "file organizer",
    "sort by type",
    "clean downloads folder",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows"],
  about:
    "Sort the files in a folder into subfolders by kind (Images, Documents…), extension or month. Preview every move first, and undo the last run.",
  run: async () => null,
  examples: [
    { name: "files sort into Images, Documents and other kinds", input: null },
    { name: "edge: a taken name gets (2), nothing is overwritten", input: null },
    { name: "invalid: moves outside the chosen folder are refused", input: null },
  ],
};
export default def;
