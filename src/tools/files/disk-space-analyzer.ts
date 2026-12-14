import type { ToolDef } from "../../core/types";

// Windows only. A studio: src/studios/desk/Scanner.tsx; the work is in src-tauri/src/desktop.rs.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "disk-space-analyzer",
  name: "Disk Space Analyzer",
  category: "Files",
  template: "studio",
  studio: () => import("../../studios/desk/Scanner"),
  keywords: [
    "disk space",
    "what is using space",
    "folder size",
    "drive usage",
    "storage analyzer",
    "treesize",
    "windirstat",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows"],
  about:
    "See which folders take the most space on a drive or folder, and drill down level by level. Nothing is changed.",
  run: async () => null,
  examples: [
    { name: "a folder's size is the sum of its files", input: null },
    { name: "edge: folders Windows won't open are counted, not fatal", input: null },
    { name: "invalid: a folder removed after choosing shows a plain message", input: null },
  ],
};
export default def;
