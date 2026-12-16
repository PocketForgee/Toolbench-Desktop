import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/OfficeView.tsx. The engine lays the chat out as a PDF (crates/engine/src/pdfin/opens.rs);
// the PDF Viewer shows it, with find.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "whatsapp-chat-viewer-and-stats",
  name: "WhatsApp Chat Viewer & Stats",
  category: "Social",
  template: "studio",
  studio: () => import("../../studios/pdf/OfficeView"),
  keywords: [
    "whatsapp chat export",
    "read whatsapp backup",
    "open whatsapp txt",
    "chat statistics",
    "who texts more",
    "whatsapp to pdf",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Opens a chat exported from WhatsApp (the .txt, or the .zip with media) as a readable conversation with dates, names, times and photos, and find. It starts with a summary: messages, words and media per person, the busiest day and the most active hour. Save it as a PDF to keep.",
  run: async () => null,
  examples: [
    { name: "Android and iPhone exports read as messages with photos (engine opens tests)", input: null },
    { name: "edge: a message over several lines stays one message", input: null },
    { name: "invalid: a text file that isn't a chat is named as such", input: null },
  ],
};
export default def;
