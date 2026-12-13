import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { checked, describe, probeAll, videoFiles } from "../_lib/media";

const def: ToolDef<FileJob, FileResult> = {
  id: "video-metadata",
  name: "Video Metadata",
  category: "Media",
  template: "file",
  keywords: ["video info", "resolution", "frame rate", "codec", "video details", "when was it recorded"],
  io: { in: "video", out: "text" },
  platforms: ["windows", "android"],
  about:
    "See a video's details: resolution, frame rate, codec, bitrate, length, sound tracks, subtitles, whether it's stored turned, and when and on what it was recorded.",
  file: { ...videoFiles(["Reading", "Read details"], true), estimate: false },
  async run(input, _o, ctx) {
    const probes = await probeAll(input.files, ctx.signal);
    return {
      outputs: [],
      errors: [],
      text: probes.map((p, i) => describe(input.files[i]!.name, p.probe)).join("\n\n"),
    };
  },
  examples: checked(
    "a 320×240 25 fps MPEG-4 clip",
    "a phone video shows it's turned 90°",
    "a text file says it isn't media",
  ),
};
export default def;
