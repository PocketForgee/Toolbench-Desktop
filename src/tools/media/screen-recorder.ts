import type { ToolDef } from "../../core/types";

// A studio: src/studios/ScreenRecorder.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "screen-recorder",
  name: "Screen Recorder",
  category: "Media",
  template: "studio",
  studio: () => import("../../studios/ScreenRecorder"),
  keywords: ["screen recorder", "record screen", "screen capture video", "record gameplay", "tutorial recording"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Record your phone's screen, with your voice if you like, to an MP4 encoded by the phone's own video chip. It keeps recording while you use other apps; stop from the notification or back here.",
  run: async () => null,
  examples: [
    { name: "the screen records to MP4 at 720p or 1080p", input: null },
    { name: "edge: stopping from the status bar still saves", input: null },
    { name: "invalid: cancelling the system prompt records nothing", input: null },
  ],
};
export default def;
