import type { ToolDef } from "../../core/types";

// A studio: src/studios/device/RefreshRate.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "display-refresh-rate-test",
  name: "Display Refresh Rate Test",
  category: "Device",
  template: "studio",
  studio: () => import("../../studios/device/RefreshRate"),
  keywords: ["refresh rate test", "hz test", "120hz test", "fps test", "screen refresh rate", "frame rate test"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Measure the rate your screen is drawing at (60, 90, 120, 144 Hz…) from 3 seconds of frames, with the slow frames counted and a moving block to see stutter.",
  run: async () => null,
  examples: [
    { name: "a 120 Hz screen reads 120 Hz", input: null },
    { name: "edge: battery saver may show 60 Hz", input: null },
    { name: "invalid: touching the screen during the test can lower it", input: null },
  ],
};
export default def;
