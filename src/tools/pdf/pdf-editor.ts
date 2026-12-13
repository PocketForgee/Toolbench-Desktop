import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/Markup.tsx. Marks are written into the page content.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "pdf-editor",
  name: "PDF Editor",
  category: "PDF",
  template: "studio",
  studio: () => import("../../studios/pdf/Markup"),
  keywords: ["edit pdf", "add text to pdf", "white out pdf", "insert image into pdf", "draw on pdf"],
  io: { in: "none", out: "pdf" },
  platforms: ["windows", "android"],
  about:
    "Write on a PDF: add text, white out what should go, draw boxes, ovals, lines and arrows, sketch with a pen and place pictures. Move or delete any mark before you save.",
  run: async () => null,
  examples: [
    { name: "Type Approved, tap page 1: the text is saved where you tapped", input: null },
    { name: "White-out over a word: it is gone in the saved PDF", input: null },
    { name: "edge: an empty text box is refused", input: null },
  ],
};
export default def;
