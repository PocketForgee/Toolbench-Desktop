import type { ToolDef } from "../../core/types";

// A studio: src/studios/DeviceTest.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "mic-speaker-webcam-test",
  name: "Mic / Speaker / Webcam Test",
  category: "Media",
  template: "studio",
  studio: () => import("../../studios/DeviceTest"),
  keywords: ["mic test", "microphone test", "speaker test", "left right test", "webcam test", "camera test"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Check your microphone (live level, plus a 3-second record and play back), speakers or headphones (left, right, both) and cameras (front and back, with the resolution) before a call or a recording.",
  run: async () => null,
  examples: [
    { name: "the mic level moves when you speak", input: null },
    { name: "edge: left plays only in the left ear", input: null },
    { name: "invalid: a phone with no camera says so", input: null },
  ],
};
export default def;
