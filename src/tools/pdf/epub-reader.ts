import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/Epub.tsx. The engine's "book" op cleans each chapter to an allow-list of tags.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "epub-reader",
  name: "EPUB Reader",
  category: "PDF",
  template: "studio",
  studio: () => import("../../studios/pdf/Epub"),
  keywords: ["epub reader", "read epub offline", "ebook reader", "open epub file", "read ebook on phone"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Read EPUB books on this device: chapters in order with their pictures, your choice of text size, serif or sans, and day, sepia or night paper. It remembers where you stopped in each book.",
  run: async () => null,
  examples: [
    { name: "Open a 2-chapter book: chapter 1 shows with its picture, Next goes to chapter 2", input: null },
    { name: "Night: dark paper, light text; A+ makes the text larger", input: null },
    { name: "edge: a file that isn't an EPUB says it can't be read", input: null },
  ],
};
export default def;
