import type { ToolDef } from "../../core/types";

// A studio: src/studios/dev/Teleprompter.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "teleprompter",
  name: "Teleprompter",
  category: "Text & writing",
  template: "studio",
  studio: () => import("../../studios/dev/Teleprompter"),
  keywords: ["teleprompter", "autocue", "scrolling script", "prompter app", "speech reader", "video script"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Scroll your script in big text at a steady speed, full screen, with mirroring for teleprompter glass. Tap or Space to pause, arrows to change speed. The script stays on this device.",
  run: async () => null,
  examples: [
    { name: "the text scrolls and pauses on tap", input: null },
    { name: "edge: mirror flips the text for glass", input: null },
    { name: "invalid: an empty script can't start", input: null },
  ],
};
export default def;
