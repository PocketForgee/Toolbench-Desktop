import type { ToolDef } from "../../core/types";

// Windows only. A studio: src/studios/desk/FolderCompare.tsx; the work is in src-tauri/src/desktop.rs.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "folder-compare",
  name: "Folder Compare",
  category: "Files",
  template: "studio",
  studio: () => import("../../studios/desk/FolderCompare"),
  keywords: ["compare folders", "folder diff", "directory compare", "sync check", "backup check", "find missing files"],
  io: { in: "none", out: "none" },
  platforms: ["windows"],
  about:
    "Compare two folders: files only on one side, files that differ, and how many match. By size and date, or byte by byte.",
  run: async () => null,
  examples: [
    { name: "a file changed on one side is listed as different", input: null },
    { name: "edge: a folder missing on one side is listed once", input: null },
    { name: "invalid: a path that isn't a folder shows a plain message", input: null },
  ],
};
export default def;
