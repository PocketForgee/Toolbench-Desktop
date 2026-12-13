import type { ToolDef } from "../../core/types";

// A studio: src/studios/PhotoEditor.tsx. The preview uses the engine's formulas; Save runs the engine on the full photo.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "photo-editor",
  name: "Photo Editor",
  category: "Images",
  template: "studio",
  studio: () => import("../../studios/PhotoEditor"),
  keywords: ["photo editor", "edit picture offline", "crop rotate brightness", "simple image editor"],
  io: { in: "none", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Edit a photo without changing the original: turn, mirror, crop to a shape, set brightness, contrast and saturation, and pick colour, black & white or sepia. Undo and redo any step, then save a new copy at full size.",
  run: async () => null,
  examples: [
    {
      name: "Pick a photo, Turn right, crop 1:1, brightness +10: the preview shows it; Save writes a full-size copy",
      input: null,
    },
    { name: "Undo three times returns to the photo as it was; Redo brings the steps back", input: null },
    { name: "edge: a file that isn't a photo says so; the original is never changed", input: null },
  ],
};
export default def;
