import type { ToolDef } from "../../core/types";

// A studio: src/studios/VoiceRecorder.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "voice-recorder",
  name: "Voice Recorder",
  category: "Media",
  template: "studio",
  studio: () => import("../../studios/VoiceRecorder"),
  keywords: ["voice recorder", "record audio", "voice memo", "dictaphone", "record lecture"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Record voice memos, lectures or music with pause and resume and a live level. Save as MP3 or M4A, or as recorded for the smallest file. Nothing is uploaded.",
  run: async () => null,
  examples: [
    { name: "a recording plays back before saving", input: null },
    { name: "edge: pause and resume make one file", input: null },
    { name: "invalid: refused mic access says how to allow it", input: null },
  ],
};
export default def;
