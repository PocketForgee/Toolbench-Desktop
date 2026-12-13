import type { ToolDef } from "../../core/types";

// A studio: src/studios/SynthStudio.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "frequency-sweep",
  name: "Frequency Sweep",
  category: "Media",
  template: "studio",
  studio: () => import("../../studios/SynthStudio"),
  keywords: ["frequency sweep", "sine sweep", "speaker test tone", "hearing range test", "chirp"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Play or save a tone that glides from one frequency to another, like 20 Hz to 20 kHz, to test speakers, find rattles or check how high you can hear.",
  run: async () => null,
  examples: [
    { name: "100 → 1000 Hz ends near 1000 Hz (tests/audio.test.ts)", input: null },
    { name: "edge: even per octave or per Hz", input: null },
    { name: "invalid: frequencies are kept between 1 Hz and 22 kHz", input: null },
  ],
};
export default def;
