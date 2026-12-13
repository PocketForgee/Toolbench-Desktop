import type { ToolDef } from "../../core/types";

// A studio: src/studios/pdf/Present.tsx. Full screen, keys and taps step through.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "pdf-presentation-mode",
  name: "PDF Presentation Mode",
  category: "PDF",
  template: "studio",
  studio: () => import("../../studios/pdf/Present"),
  keywords: ["present pdf full screen", "pdf slideshow", "pdf presenter", "use pdf as slides", "clicker pdf"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Show a PDF as slides: full screen on black, one page at a time. Arrow keys, Space or a clicker step on; tap or swipe on a phone. B blanks the screen; a clock shows time spent.",
  run: async () => null,
  examples: [
    { name: "Start at page 3: page 3 fills the screen and → goes to 4", input: null },
    { name: "Press B: the screen goes black, B again brings it back", input: null },
    { name: "edge: Esc ends the show", input: null },
  ],
};
export default def;
