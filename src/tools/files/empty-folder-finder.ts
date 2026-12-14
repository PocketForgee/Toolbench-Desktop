import type { ToolDef } from "../../core/types";

// Windows only. A studio: src/studios/desk/Scanner.tsx; the work is in src-tauri/src/desktop.rs.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "empty-folder-finder",
  name: "Empty Folder Finder",
  category: "Files",
  template: "studio",
  studio: () => import("../../studios/desk/Scanner"),
  keywords: [
    "empty folders",
    "remove empty folders",
    "delete empty directories",
    "clean up folders",
    "empty directory finder",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows"],
  about:
    "Find folders with no files anywhere inside them and remove them in one go. A folder that gains a file before you remove it is kept.",
  run: async () => null,
  examples: [
    { name: "a nested run of empty folders is listed once", input: null },
    { name: "edge: a folder with a hidden file is not empty", input: null },
    { name: "invalid: removing never touches a folder with files", input: null },
  ],
};
export default def;
