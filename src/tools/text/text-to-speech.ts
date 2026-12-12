import type { ToolDef } from "../../core/types";

// A studio: the screen is src/studios/TextToSpeech.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "text-to-speech",
  name: "Text to Speech",
  category: "Text & writing",
  template: "studio",
  studio: () => import("../../studios/TextToSpeech"),
  keywords: ["text to speech", "read aloud", "tts", "speak text", "text to voice", "read text out loud"],
  io: { in: "text", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Reads text aloud with the voices already on your device, at the speed and pitch you choose. On Android you can also save it as a WAV file. Voices marked 'needs internet' are the only ones that go online.",
  run: async () => null,
  examples: [
    { name: "a paragraph is read with the default voice", input: null },
    { name: "edge: text over 3,900 characters is read up to the limit, with a note", input: null },
    { name: "invalid: a phone with no speech engine says to install one", input: null },
  ],
};
export default def;
