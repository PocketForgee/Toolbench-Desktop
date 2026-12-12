import type { ToolDef } from "../../core/types";

// A studio: src/studios/NoisePlayer.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "white-pink-brown-noise",
  name: "White / Pink / Brown Noise",
  category: "Utilities",
  template: "studio",
  studio: () => import("../../studios/NoisePlayer"),
  keywords: ["white noise", "pink noise", "brown noise", "sleep sounds", "focus noise", "noise generator"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Steady white, pink or brown noise to sleep, focus or mask sounds around you, with a sleep timer that fades out. Made on the device, no recordings needed.",
  run: async () => null,
  examples: [
    { name: "Play pink: rain-like noise fades in over a second and loops without a gap", input: null },
    { name: "Sleep timer 30 min: it fades out over the last 10 seconds and stops", input: null },
    { name: "edge: switching to brown while playing swaps the sound without stopping", input: null },
  ],
};
export default def;
