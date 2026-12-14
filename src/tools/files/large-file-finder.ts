import type { ToolDef } from "../../core/types";

// Windows only. A studio: src/studios/desk/Scanner.tsx; the work is in src-tauri/src/desktop.rs.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "large-file-finder",
  name: "Large File Finder",
  category: "Files",
  template: "studio",
  studio: () => import("../../studios/desk/Scanner"),
  keywords: ["large files", "biggest files", "find big files", "free up space", "huge files", "file size finder"],
  io: { in: "none", out: "none" },
  platforms: ["windows"],
  about:
    "List the 500 largest files in a folder or drive, biggest first, and open any of them in Explorer to delete or move it.",
  run: async () => null,
  examples: [
    { name: "the biggest file is listed first", input: null },
    { name: "edge: the 1 GB+ filter can show none", input: null },
    { name: "invalid: nothing is deleted from here", input: null },
  ],
};
export default def;
