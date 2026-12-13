import type { ToolDef } from "../../core/types";

// A studio: src/studios/device/Compass.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "compass",
  name: "Compass",
  category: "Travel",
  template: "studio",
  studio: () => import("../../studios/device/Compass"),
  keywords: ["compass", "direction finder", "north direction", "digital compass", "heading", "qibla direction"],
  io: { in: "none", out: "none" },
  platforms: ["android"],
  about:
    "A compass from the phone's motion sensors: the heading in degrees and N, NE, E… on a dial that keeps north up. Works offline; it tells you when it needs a figure-8 calibration.",
  run: async () => null,
  examples: [
    { name: "the heading changes as the phone turns", input: null },
    { name: "edge: asks for calibration near metal", input: null },
    { name: "invalid: a phone without a magnetometer says so", input: null },
  ],
};
export default def;
