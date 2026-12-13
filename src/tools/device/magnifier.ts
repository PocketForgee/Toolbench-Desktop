import type { ToolDef } from "../../core/types";

// A studio: src/studios/device/Magnifier.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "magnifier",
  name: "Magnifier",
  category: "Device",
  template: "studio",
  studio: () => import("../../studios/device/Magnifier"),
  keywords: ["magnifier", "magnifying glass", "zoom camera", "read small text", "loupe", "magnify"],
  io: { in: "none", out: "none" },
  platforms: ["android"],
  about:
    "Use the back camera as a magnifying glass: zoom up to 10×, turn on the light, and tap to freeze the picture so small print is easy to read.",
  run: async () => null,
  examples: [
    { name: "zoom enlarges the text", input: null },
    { name: "edge: freeze holds the frame", input: null },
    { name: "invalid: refused camera says so", input: null },
  ],
};
export default def;
