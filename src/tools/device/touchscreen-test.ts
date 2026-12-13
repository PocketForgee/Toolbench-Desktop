import type { ToolDef } from "../../core/types";

// A studio: src/studios/device/TouchTest.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "touchscreen-test",
  name: "Touchscreen Test",
  category: "Device",
  template: "studio",
  studio: () => import("../../studios/device/TouchTest"),
  keywords: [
    "touchscreen test",
    "touch test",
    "dead zone test",
    "multi touch test",
    "screen touch check",
    "digitizer test",
  ],
  io: { in: "none", out: "none" },
  platforms: ["android"],
  about:
    "Find dead spots on a touchscreen: draw with every finger to see breaks and count how many touches it takes at once, or fill a grid until every cell turns green.",
  run: async () => null,
  examples: [
    { name: "lines follow each finger", input: null },
    { name: "edge: counts ten fingers at once", input: null },
    { name: "invalid: a dead strip leaves cells empty", input: null },
  ],
};
export default def;
