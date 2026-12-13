import type { ToolDef } from "../../core/types";

// A studio: src/studios/SynthStudio.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "dtmf-tone-generator",
  name: "DTMF Tone Generator",
  category: "Media",
  template: "studio",
  studio: () => import("../../studios/SynthStudio"),
  keywords: ["dtmf", "phone keypad tones", "touch tones", "dial tones", "telephone beeps"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Play the keypad tones phones send when you press numbers, one key at a time or a whole number, and save them as a WAV. Useful for testing phone systems and radios.",
  run: async () => null,
  examples: [
    { name: "key 5 is 770 + 1336 Hz (tests/audio.test.ts)", input: null },
    { name: "edge: a comma pauses half a second", input: null },
    { name: "invalid: letters other than A–D are skipped", input: null },
  ],
};
export default def;
