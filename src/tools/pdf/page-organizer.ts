import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/Organizer.tsx. Thumbnails; the engine's arrange op writes the result.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "page-organizer",
  name: "Page Organizer",
  category: "PDF",
  template: "studio",
  studio: () => import("../../studios/pdf/Organizer"),
  keywords: [
    "reorder pdf pages",
    "rotate pdf pages",
    "delete pdf pages",
    "duplicate pdf page",
    "add blank page to pdf",
  ],
  io: { in: "none", out: "pdf" },
  platforms: ["windows", "android"],
  about:
    "See every page as a thumbnail. Drag pages into a new order, turn, copy or delete the ones you select, add blank pages, then save one tidy PDF.",
  run: async () => null,
  examples: [
    { name: "Drag page 4 to the front and save: the PDF starts with the old page 4", input: null },
    { name: "Select 2 pages, Turn right: both are saved turned 90°", input: null },
    { name: "edge: deleting every page is refused", input: null },
  ],
};
export default def;
