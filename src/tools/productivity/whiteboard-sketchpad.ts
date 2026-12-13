import type { ToolDef } from "../../core/types";

// A studio: src/studios/diagram/Whiteboard.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "whiteboard-sketchpad",
  name: "Whiteboard / Sketchpad",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/diagram/Whiteboard"),
  keywords: ["whiteboard", "sketchpad", "drawing pad", "doodle", "draw diagram", "handwriting board"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Draw with a pen or marker, add lines, arrows, boxes, circles and text, and erase by touching. Two fingers pan and zoom. Saved as you go; save as PNG or SVG.",
  run: async () => null,
  examples: [
    { name: "a stroke is one undo step and is there after a restart", input: null },
    { name: "edge: a second finger pans instead of drawing", input: null },
    { name: "invalid: a board over 5,000 marks says it's full", input: null },
  ],
};
export default def;
