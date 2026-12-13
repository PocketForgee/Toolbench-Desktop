import type { ToolDef } from "../../core/types";

// A studio: src/studios/DocScanner.tsx. Straightening, clean-up and the PDF are engine steps (ops perspective, pdfw).
const def: ToolDef<null, null, Record<string, never>> = {
  id: "document-scanner-camera-pdf",
  name: "Document Scanner (camera → PDF)",
  category: "Images",
  template: "studio",
  studio: () => import("../../studios/DocScanner"),
  keywords: ["document scanner", "scan to pdf", "camera scanner", "scan pages with phone"],
  io: { in: "none", out: "pdf" },
  platforms: ["windows", "android"],
  about:
    "Scan paper with the camera into one PDF: photograph each page, drag its four corners onto the paper's corners to straighten it, pick black and white, gray or colour, and save. Works with photos you already have too. Nothing is uploaded.",
  run: async () => null,
  examples: [
    { name: "Scan a page, drag the corners, Make PDF: a straightened A4 page in the PDF", input: null },
    { name: "Add photos: three existing photos become three pages, in order", input: null },
    { name: "edge: a refused camera says how to allow it; Add photos still works", input: null },
  ],
};
export default def;
