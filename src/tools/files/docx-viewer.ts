import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/OfficeView.tsx. The engine lays the file out as a PDF; the PDF Viewer shows it.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "docx-viewer",
  name: "DOCX Viewer",
  category: "Files",
  template: "studio",
  studio: () => import("../../studios/pdf/OfficeView"),
  keywords: ["open docx", "word viewer", "read word file", "docx reader", "view document offline"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Opens Word documents (.docx) to read on the phone: headings, paragraphs, lists, tables and pictures, laid out as pages, with find. Read-only; old .doc files aren't supported.",
  run: async () => null,
  examples: [
    { name: "a file with headings, a table and a picture opens as pages (engine pdfin tests)", input: null },
    { name: "edge: find marks every match on the page", input: null },
    { name: "invalid: a .txt picked by mistake is named as the wrong kind", input: null },
  ],
};
export default def;
