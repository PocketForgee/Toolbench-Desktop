import type { ToolDef } from "../../core/types";

// A studio: src/studios/device/BubbleLevel.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "bubble-level",
  name: "Bubble Level",
  category: "Travel",
  template: "studio",
  studio: () => import("../../studios/device/BubbleLevel"),
  keywords: ["bubble level", "spirit level", "level tool", "angle finder", "inclinometer", "check if straight"],
  io: { in: "none", out: "none" },
  platforms: ["android"],
  about:
    "A spirit level from the phone's gravity sensor: a round bubble when the phone lies flat, a line and angle when it stands on its edge, to 0.1°. Set zero to cancel a camera bump.",
  run: async () => null,
  examples: [
    { name: "turns green within half a degree", input: null },
    { name: "edge: standing on its edge shows the angle", input: null },
    { name: "invalid: no sensor says so", input: null },
  ],
};
export default def;
