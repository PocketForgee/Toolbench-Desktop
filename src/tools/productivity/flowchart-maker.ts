import type { ToolDef } from "../../core/types";

// A studio: src/studios/diagram/Flowchart.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "flowchart-maker",
  name: "Flowchart Maker",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/diagram/Flowchart"),
  keywords: [
    "flowchart maker",
    "process diagram",
    "decision chart",
    "workflow diagram",
    "flow diagram",
    "yes no chart",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Make a flowchart by listing steps: pick each one's shape and where it goes next, with Yes and No for questions. It's laid out for you; save as PNG, SVG or Mermaid code.",
  run: async () => null,
  examples: [
    { name: "a question step draws Yes and No arrows", input: null },
    { name: "edge: deleting a step removes the arrows to it", input: null },
    { name: "invalid: a step pointing nowhere just ends the flow", input: null },
  ],
};
export default def;
