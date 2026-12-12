import type { ToolDef } from "../../core/types";

// A studio: src/studios/Metronome.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "metronome",
  name: "Metronome",
  category: "Utilities",
  template: "studio",
  studio: () => import("../../studios/Metronome"),
  keywords: ["metronome", "bpm", "click track", "tap tempo", "practice tempo", "beat keeper"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "A steady metronome from 30 to 300 BPM with accented first beats, any time signature, subdivisions and tap tempo. Timed on the audio clock so it doesn't drift.",
  run: async () => null,
  examples: [
    { name: "Start at 100 BPM in 4: accented click on beat 1, the dots light in turn", input: null },
    { name: "Tap tempo four times half a second apart: 120 BPM", input: null },
    { name: "edge: triplets add two softer clicks between beats", input: null },
  ],
};
export default def;
