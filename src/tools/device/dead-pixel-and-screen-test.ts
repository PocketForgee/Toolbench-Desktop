import type { ToolDef } from "../../core/types";

// A studio: src/studios/device/ScreenTest.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "dead-pixel-and-screen-test",
  name: "Dead Pixel & Screen Test",
  category: "Device",
  template: "studio",
  studio: () => import("../../studios/device/ScreenTest"),
  keywords: ["dead pixel test", "stuck pixel", "screen test", "display test", "backlight bleed", "banding test"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Fill the screen with black, white, red, green, blue and grey, then a gradient and a fine checkerboard, to spot dead or stuck pixels, backlight bleed and banding. Tap for the next colour.",
  run: async () => null,
  examples: [
    { name: "each tap shows the next colour", input: null },
    { name: "edge: Esc or a long press leaves", input: null },
    { name: "invalid: dust can look like a pixel, so clean first", input: null },
  ],
};
export default def;
