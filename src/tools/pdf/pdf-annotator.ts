import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/Markup.tsx. Real PDF comments (highlight, underline, notes) other apps can edit.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "pdf-annotator",
  name: "PDF Annotator",
  category: "PDF",
  template: "studio",
  studio: () => import("../../studios/pdf/Markup"),
  keywords: ["annotate pdf", "highlight pdf", "comment on pdf", "sticky note pdf", "underline pdf text"],
  io: { in: "none", out: "pdf" },
  platforms: ["windows", "android"],
  about:
    "Mark up a PDF with real comments: highlight, underline or strike text, add sticky notes, text, pen marks, boxes and arrows. Other PDF apps list them and can change or remove them.",
  run: async () => null,
  examples: [
    { name: "Drag a highlight over a line: it saves as a yellow Highlight comment", input: null },
    { name: "Add a note: other apps show it as a sticky note", input: null },
    { name: "edge: Undo removes the last mark", input: null },
  ],
};
export default def;
