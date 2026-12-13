import type { ToolDef } from "../../core/types";

// A studio: src/studios/device/ClickSpeed.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "click-speed-test-cps",
  name: "Click Speed Test (CPS)",
  category: "Device",
  template: "studio",
  studio: () => import("../../studios/device/ClickSpeed"),
  keywords: ["click speed test", "cps test", "clicks per second", "tap speed", "click test", "jitter click"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Tap or click as fast as you can for 1, 5, 10 or 30 seconds and get your clicks a second. The clock starts on the first tap; your best for each length is kept.",
  run: async () => null,
  examples: [
    { name: "counts taps for five seconds", input: null },
    { name: "edge: one second mode", input: null },
    { name: "invalid: taps after time are ignored", input: null },
  ],
};
export default def;
