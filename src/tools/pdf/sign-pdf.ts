import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/Markup.tsx. The signature is a picture placed into the page.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "sign-pdf",
  name: "Sign PDF",
  category: "PDF",
  template: "studio",
  studio: () => import("../../studios/pdf/Markup"),
  keywords: ["sign pdf", "add signature to pdf", "e-sign pdf offline", "draw signature", "type signature pdf"],
  io: { in: "none", out: "pdf" },
  platforms: ["windows", "android"],
  about:
    "Sign a PDF on this device: draw your signature with a finger or type it in a handwriting face, place it, resize it, add the date, and save. Nothing is uploaded.",
  run: async () => null,
  examples: [
    { name: "Draw a signature, tap the line: it is placed and saved on that page", input: null },
    { name: "Date: today's date is added where you tap", input: null },
    { name: "edge: Bigger and Smaller resize the signature before saving", input: null },
  ],
};
export default def;
