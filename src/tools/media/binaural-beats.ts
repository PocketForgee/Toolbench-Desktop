import type { ToolDef } from "../../core/types";

// A studio: src/studios/SynthStudio.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "binaural-beats",
  name: "Binaural Beats",
  category: "Media",
  template: "studio",
  studio: () => import("../../studios/SynthStudio"),
  keywords: ["binaural beats", "focus sounds", "sleep tones", "meditation tones", "brainwave"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Play or save binaural beats: a slightly different tone in each ear so you hear a slow beat between them, from delta (sleep) to beta (focus). Needs headphones; the effects are not well proven.",
  run: async () => null,
  examples: [
    { name: "10 Hz on 200 Hz puts 195 Hz left and 205 Hz right (tests/audio.test.ts)", input: null },
    { name: "edge: saved as stereo WAV", input: null },
    { name: "invalid: beats are kept between 1 and 40 Hz", input: null },
  ],
};
export default def;
