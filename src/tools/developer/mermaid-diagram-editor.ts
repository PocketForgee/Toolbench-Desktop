import type { ToolDef } from "../../core/types";

// A studio: src/studios/diagram/MermaidEditor.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "mermaid-diagram-editor",
  name: "Mermaid Diagram Editor",
  category: "Developer",
  template: "studio",
  studio: () => import("../../studios/diagram/MermaidEditor"),
  keywords: ["mermaid editor", "mermaid live", "diagram as code", "sequence diagram", "mermaid to png", "er diagram"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Write Mermaid code and see the diagram as you type: flowcharts, sequence, class, state, ER, Gantt, pie, mind maps and timelines. Save as PNG, SVG or .mmd. Works offline.",
  run: async () => null,
  examples: [
    { name: "an example flowchart draws", input: null },
    { name: "edge: a typo shows Mermaid's message and keeps the last good drawing", input: null },
    { name: "invalid: an empty diagram can't be saved as a picture", input: null },
  ],
};
export default def;
