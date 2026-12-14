import type { ToolDef } from "../../core/types";

// Windows only. A studio: src/studios/desk/Eyedropper.tsx; the work is in src-tauri/src/desktop.rs.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "screen-eyedropper",
  name: "Screen Eyedropper",
  category: "Design",
  template: "studio",
  studio: () => import("../../studios/desk/Eyedropper"),
  keywords: [
    "color picker screen",
    "eyedropper",
    "pick color from screen",
    "pixel color",
    "hex from screen",
    "colour picker",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows"],
  about:
    "Point at any colour anywhere on screen and press Ctrl to keep it as HEX, RGB or HSL. Esc stops. Kept colours are saved.",
  run: async () => null,
  examples: [
    { name: "the colour under the pointer shows live", input: null },
    { name: "edge: several colours kept in a row", input: null },
    { name: "invalid: Esc stops without keeping", input: null },
  ],
};
export default def;
