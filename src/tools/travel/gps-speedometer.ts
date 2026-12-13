import type { ToolDef } from "../../core/types";

// A studio: src/studios/device/Speedometer.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "gps-speedometer",
  name: "GPS Speedometer",
  category: "Travel",
  template: "studio",
  studio: () => import("../../studios/device/Speedometer"),
  keywords: ["speedometer", "gps speed", "speed meter", "trip meter", "cycling speed", "running speed"],
  io: { in: "none", out: "none" },
  platforms: ["android"],
  about:
    "Your speed from GPS in km/h, mph or m/s, with the trip's distance, top and average speed. No internet needed. Location is asked for only when you tap Start and stops when you leave.",
  run: async () => null,
  examples: [
    { name: "speed shows after the first fix", input: null },
    { name: "edge: poor fixes are left out of the distance", input: null },
    { name: "invalid: refused location shows Open settings", input: null },
  ],
};
export default def;
