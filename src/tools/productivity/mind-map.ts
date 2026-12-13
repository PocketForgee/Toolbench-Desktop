import type { ToolDef } from "../../core/types";

// A studio: src/studios/diagram/MindMap.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "mind-map",
  name: "Mind Map",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/diagram/MindMap"),
  keywords: ["mind map", "brainstorm", "idea map", "concept map", "mind mapping", "outline to map"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Brainstorm as an outline (Enter for the next idea, Tab to go a level in) and see it drawn as a colourful map. Zoom and pan; save as PNG, SVG or a Markdown outline.",
  run: async () => null,
  examples: [
    { name: "a new idea appears on the map in its branch colour", input: null },
    { name: "edge: Tab moves an idea under the one above, Shift+Tab back out", input: null },
    { name: "invalid: the main idea can't be deleted", input: null },
  ],
};
export default def;
