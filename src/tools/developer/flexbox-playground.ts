import type { ToolDef } from "../../core/types";

// A studio: src/studios/dev/FlexboxPlayground.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "flexbox-playground",
  name: "Flexbox Playground",
  category: "Developer",
  template: "studio",
  studio: () => import("../../studios/dev/FlexboxPlayground"),
  keywords: ["flexbox playground", "css flexbox", "flex layout", "justify content", "align items", "learn flexbox"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Change flex-direction, wrap, justify-content, align-items, gap and each item's grow, shrink, basis, order and align-self, and watch the boxes move. Copy the CSS.",
  run: async () => null,
  examples: [
    { name: "space-between spreads the items", input: null },
    { name: "edge: order -1 moves an item first", input: null },
    { name: "invalid: a bad flex-basis is marked and left out of the CSS", input: null },
  ],
};
export default def;
