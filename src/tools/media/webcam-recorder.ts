import type { ToolDef } from "../../core/types";

// A studio: src/studios/WebcamRecorder.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "webcam-recorder",
  name: "Webcam Recorder",
  category: "Media",
  template: "studio",
  studio: () => import("../../studios/WebcamRecorder"),
  keywords: ["record video", "webcam recorder", "selfie video", "camera recorder", "video message"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Record a video from the front or back camera with sound, watch it back, and save it as MP4 (plays everywhere) or as recorded.",
  run: async () => null,
  examples: [
    { name: "a clip plays back before saving", input: null },
    { name: "edge: switching cameras before recording", input: null },
    { name: "invalid: refused camera access says how to allow it", input: null },
  ],
};
export default def;
