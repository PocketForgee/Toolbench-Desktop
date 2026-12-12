import type { ToolDef } from "../../core/types";

// A studio: src/studios/ToneGenerator.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "tone-generator",
  name: "Tone Generator",
  category: "Utilities",
  template: "studio",
  studio: () => import("../../studios/ToneGenerator"),
  keywords: ["tone generator", "frequency generator", "sine wave", "test tone", "hearing test", "hz generator"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Play a pure tone from 20 Hz to 20 kHz as a sine, square, triangle or sawtooth wave, retune it while it plays, and save it as a WAV file. For testing speakers, tuning and hearing checks.",
  run: async () => null,
  examples: [
    { name: "Play at A 440: a steady sine; dragging the slider glides the pitch", input: null },
    { name: "Save WAV with length 5 s: a 16-bit mono file", input: null },
    { name: "edge: typing 19 Hz is ignored; the range is 20 to 20,000 Hz", input: null },
  ],
};
export default def;
