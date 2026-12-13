import type { ToolDef } from "../../core/types";

// A studio: src/studios/notes/Lists.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "checklist-maker",
  name: "Checklist Maker",
  category: "Productivity",
  template: "studio",
  studio: () => import("../../studios/notes/Lists"),
  keywords: [
    "checklist maker",
    "packing list",
    "printable checklist",
    "moving checklist",
    "checklist template",
    "tick list",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Make a checklist from scratch or a starter list (packing, moving, party and more), with sections. Untick all to reuse it, or save it as a printable PDF.",
  run: async () => null,
  examples: [
    { name: "a starter list fills the checklist with sections", input: null },
    { name: "edge: untick all keeps every item", input: null },
    { name: "invalid: an empty list can't be saved as PDF", input: null },
  ],
};
export default def;
