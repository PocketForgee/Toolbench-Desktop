import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/FormBuild.tsx. Adds AcroForm fields.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "pdf-form-builder",
  name: "PDF Form Builder",
  category: "PDF",
  template: "studio",
  studio: () => import("../../studios/pdf/FormBuild"),
  keywords: ["create fillable pdf", "add form fields to pdf", "make pdf form", "add checkbox to pdf", "pdf text field"],
  io: { in: "none", out: "pdf" },
  platforms: ["windows", "android"],
  about:
    "Turn any PDF into a fillable form: drag boxes for text, long text, tick boxes and lists, name them, and save. Any PDF app can then fill it in.",
  run: async () => null,
  examples: [
    { name: "Drag a box and save: the PDF has a text field there", input: null },
    { name: "Add two fields called Name: saving asks for different names", input: null },
    { name: "edge: tap without dragging makes a field of the usual size", input: null },
  ],
};
export default def;
