import type { ToolDef } from "../../core/types";

// A studio: src/studios/dev/CubicBezier.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "cubic-bezier-editor",
  name: "Cubic Bezier Editor",
  category: "Developer",
  template: "studio",
  studio: () => import("../../studios/dev/CubicBezier"),
  keywords: [
    "cubic bezier",
    "easing curve",
    "css timing function",
    "animation easing",
    "ease in out",
    "bezier curve editor",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Drag two handles to shape a CSS easing curve, compare its motion with linear, start from presets like ease-out-back, and copy the cubic-bezier() value.",
  run: async () => null,
  examples: [
    { name: "dragging a handle updates the CSS value", input: null },
    { name: "edge: y can overshoot for a bounce", input: null },
    { name: "invalid: x outside 0–1 is clamped", input: null },
  ],
};
export default def;
