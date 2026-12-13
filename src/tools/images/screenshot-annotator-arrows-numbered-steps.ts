import type { ToolDef } from "../../core/types";

// A studio: src/studios/Annotator.tsx. Drawn on a full-size canvas, so the PNG matches the screen.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "screenshot-annotator-arrows-numbered-steps",
  name: "Screenshot Annotator (arrows, numbered steps)",
  category: "Images",
  template: "studio",
  studio: () => import("../../studios/Annotator"),
  keywords: ["annotate screenshot", "draw arrows on screenshot", "numbered steps on image", "blur part of screenshot"],
  io: { in: "none", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Mark up a screenshot to show someone how: arrows, boxes, numbered steps that count themselves, text, a highlighter, and Hide to pixelate passwords or names. Undo any step, then save a full-size PNG.",
  run: async () => null,
  examples: [
    { name: "Pick a screenshot, tap three times with 1 2 3: steps 1, 2 and 3 appear in red", input: null },
    { name: "Hide, drag over an email address: it is pixelated in the saved PNG", input: null },
    { name: "edge: a file that isn't a picture says so; Undo removes the last mark", input: null },
  ],
};
export default def;
