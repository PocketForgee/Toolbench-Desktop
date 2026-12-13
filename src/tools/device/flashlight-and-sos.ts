import type { ToolDef } from "../../core/types";

// A studio: src/studios/device/Flashlight.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "flashlight-and-sos",
  name: "Flashlight & SOS",
  category: "Device",
  template: "studio",
  studio: () => import("../../studios/device/Flashlight"),
  keywords: ["flashlight", "torch", "sos light", "strobe light", "emergency light", "morse sos"],
  io: { in: "none", out: "none" },
  platforms: ["android"],
  about:
    "Turn the camera flash on as a torch, flash SOS in Morse code, or strobe it up to 10 times a second. The flash goes off when you leave the screen.",
  run: async () => null,
  examples: [
    { name: "the flash turns on", input: null },
    { name: "edge: SOS repeats dot-dot-dot dash-dash-dash", input: null },
    { name: "invalid: a phone with no flash says so", input: null },
  ],
};
export default def;
