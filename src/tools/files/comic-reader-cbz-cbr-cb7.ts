import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/OfficeView.tsx. The engine unpacks the comic and lays its pages out as a PDF
// (src-tauri/src/jobs.rs, "comic-pdf"); the PDF Viewer shows it.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "comic-reader-cbz-cbr-cb7",
  name: "Comic Reader (CBZ / CBR / CB7)",
  category: "Files",
  template: "studio",
  studio: () => import("../../studios/pdf/OfficeView"),
  keywords: ["cbz reader", "cbr reader", "open cbr", "comic book", "manga reader", "cbz to pdf"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Opens comic book files (CBZ, CBR, CB7 and CBT) and shows the pages in reading order, page 2 before page 10. Zoom, swipe through, and save the comic as a PDF that opens anywhere.",
  run: async () => null,
  examples: [
    { name: "pages come in reading order, hidden files left out (engine formats tests)", input: null },
    { name: "edge: a comic with no pictures says so", input: null },
    { name: "invalid: a file that isn't a comic archive is refused", input: null },
  ],
};
export default def;
