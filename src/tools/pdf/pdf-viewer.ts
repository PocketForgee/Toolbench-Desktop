import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/Viewer.tsx. Pages are drawn by the engine as they scroll into view.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "pdf-viewer",
  name: "PDF Viewer",
  category: "PDF",
  template: "studio",
  studio: () => import("../../studios/pdf/Viewer"),
  keywords: ["open pdf", "read pdf offline", "pdf reader", "search inside pdf", "pdf night mode"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Read any PDF: smooth scrolling, zoom, night mode, jump to a page or a bookmark, and find words with every match marked on the page.",
  run: async () => null,
  examples: [
    { name: "Open a 4-page PDF: all pages scroll, the page box follows", input: null },
    { name: "Find chapter: matches are marked and Next steps through them", input: null },
    { name: "edge: a damaged file says it can't be opened", input: null },
  ],
};
export default def;
