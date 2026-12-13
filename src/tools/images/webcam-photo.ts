import type { ToolDef } from "../../core/types";

// A studio: src/studios/WebcamPhoto.tsx.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "webcam-photo",
  name: "Webcam Photo",
  category: "Images",
  template: "studio",
  studio: () => import("../../studios/WebcamPhoto"),
  keywords: ["webcam photo", "take a picture with webcam", "selfie camera", "camera with timer"],
  io: { in: "none", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Take a photo with the front or back camera, with a 3 or 10 second self-timer, and save it as a JPG. The picture stays on your device.",
  run: async () => null,
  examples: [
    { name: "Start camera, Take photo: the photo shows with Save and Retake", input: null },
    { name: "Self-timer 3 s counts down on screen, then takes the photo", input: null },
    { name: "edge: a refused camera says how to allow it in settings", input: null },
  ],
};
export default def;
