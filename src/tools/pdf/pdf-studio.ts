import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/Organizer.tsx. Page Organizer with several PDFs at once.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "pdf-studio",
  name: "PDF Studio",
  category: "PDF",
  template: "studio",
  studio: () => import("../../studios/pdf/Organizer"),
  keywords: [
    "combine pages from several pdfs",
    "pdf workspace",
    "rearrange pages across pdfs",
    "extract pages from pdfs",
    "pdf page studio",
  ],
  io: { in: "none", out: "pdf" },
  platforms: ["windows", "android"],
  about:
    "Bring several PDFs into one set of pages: mix and reorder them, turn, copy, delete, add blank pages, then save it all as one PDF or save just the pages you select.",
  run: async () => null,
  examples: [
    { name: "Open two PDFs, drag a page from the second to the front: the saved PDF starts with it", input: null },
    { name: "Select 3 pages, Save selected: a 3-page PDF", input: null },
    { name: "edge: one PDF works like Page Organizer", input: null },
  ],
};
export default def;
