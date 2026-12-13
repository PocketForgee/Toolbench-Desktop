import type { ToolDef } from "../../core/types";

// A studio: src/studios/Tuner.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "guitar-and-chromatic-tuner",
  name: "Guitar & Chromatic Tuner",
  category: "Media",
  template: "studio",
  studio: () => import("../../studios/Tuner"),
  keywords: ["guitar tuner", "tune guitar", "chromatic tuner", "ukulele tuner", "bass tuner", "pitch detector"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Tune a guitar, bass, ukulele or any instrument with the microphone. It shows the note, how many cents off it is, and whether to tighten or loosen. The reference A can be moved from 440 Hz.",
  run: async () => null,
  examples: [
    { name: "a 110 Hz A string reads A2, 0 cents (YIN tests in tests/mic.test.ts)", input: null },
    { name: "edge: 445 Hz reads A4 +20 cents", input: null },
    { name: "invalid: silence below −50 dB shows no note", input: null },
  ],
};
export default def;
