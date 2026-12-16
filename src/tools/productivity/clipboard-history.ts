import type { ToolDef } from "../../core/types";

// Windows only. A studio: src/studios/desk/ClipboardHistory.tsx; the work is in src-tauri/src/desktop.rs.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "clipboard-history",
  name: "Clipboard History",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/desk/ClipboardHistory"),
  keywords: ["clipboard manager", "clipboard history", "copy history", "paste history", "win v", "copied text list"],
  io: { in: "none", out: "none" },
  platforms: ["windows"],
  about:
    "Keep a searchable list of the text you copy in any app while Toolbench is open, and copy any of it again. The list stays in memory only; text password managers mark as private is skipped.",
  run: async () => null,
  examples: [
    { name: "copied text appears newest first", input: null },
    { name: "edge: the same text copied twice is listed once", input: null },
    { name: "invalid: text a password manager marks private is not recorded", input: null },
  ],
};
export default def;
