import type { ToolDef } from "../../core/types";

// A studio: src/studios/ReactionTest.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "reaction-time-test",
  name: "Reaction Time Test",
  category: "Health",
  template: "studio",
  studio: () => import("../../studios/ReactionTest"),
  keywords: [
    "reaction time",
    "reflex test",
    "reaction test",
    "how fast are my reflexes",
    "tap speed",
    "human benchmark",
  ],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about: "Tap when the box turns green: five tries, your average and your best average kept on this device.",
  run: async () => null,
  examples: [
    { name: "five tries show each time and the average", input: null },
    { name: "edge: tapping before green says too soon and doesn't count", input: null },
    { name: "edge: works with Space or Enter on a keyboard", input: null },
  ],
};
export default def;
