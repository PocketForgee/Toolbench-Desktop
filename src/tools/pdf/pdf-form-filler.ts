import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/FormFill.tsx. Uses the form's own fields.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "pdf-form-filler",
  name: "PDF Form Filler",
  category: "PDF",
  template: "studio",
  studio: () => import("../../studios/pdf/FormFill"),
  keywords: ["fill pdf form", "fill in pdf", "pdf form fields", "complete pdf application", "flatten pdf form"],
  io: { in: "none", out: "pdf" },
  platforms: ["windows", "android"],
  about:
    "Fill a PDF form as a plain list of its fields: text, tick boxes, choices. Tap a box on the page to jump to its field. Save it editable or flattened.",
  run: async () => null,
  examples: [
    { name: "A 3-field form: type a name, tick agree, pick Pune, save: all three are filled", input: null },
    { name: "Flatten: the answers are part of the page", input: null },
    { name: "edge: a PDF with no fields says so", input: null },
  ],
};
export default def;
