import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/OfficeView.tsx. The engine lays the file out as a PDF; the PDF Viewer shows it.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "pptx-viewer",
  name: "PPTX Viewer",
  category: "Files",
  template: "studio",
  studio: () => import("../../studios/pdf/OfficeView"),
  keywords: ["open pptx", "powerpoint viewer", "view slides", "pptx reader", "presentation viewer"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Opens PowerPoint presentations (.pptx) as one page per slide with their titles, points, tables and pictures, with find. Layout positions, themes and animations aren't drawn.",
  run: async () => null,
  examples: [
    { name: "a file with headings, a table and a picture opens as pages (engine pdfin tests)", input: null },
    { name: "edge: find marks every match on the page", input: null },
    { name: "invalid: a .txt picked by mistake is named as the wrong kind", input: null },
  ],
};
export default def;
