import type { ToolDef } from "../../core/types";

// A studio: src/studios/SoundMeter.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "sound-level-meter-db",
  name: "Sound Level Meter (dB)",
  category: "Media",
  template: "studio",
  studio: () => import("../../studios/SoundMeter"),
  keywords: ["decibel meter", "noise level", "db meter", "how loud", "sound meter"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Measure how loud it is around you in decibels, with the minimum, average and peak and what that level is like. Phone mics aren't calibrated, so readings are approximate; set an offset against a real meter for better accuracy.",
  run: async () => null,
  examples: [
    { name: "a full-scale tone reads 0 dBFS before the offset (tests/mic.test.ts)", input: null },
    { name: "edge: the offset is remembered", input: null },
    { name: "invalid: refused mic access says how to allow it", input: null },
  ],
};
export default def;
