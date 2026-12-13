import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { checked, done, perFile, videoFiles } from "../_lib/media";

const def: ToolDef<FileJob, FileResult> = {
  id: "remove-audio-from-video",
  name: "Remove Audio from Video",
  category: "Media",
  template: "file",
  keywords: ["mute video", "remove sound", "silent video", "delete audio track", "no audio"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about: "Make a silent copy of a video. The picture is copied as it is, so it's instant and loses no quality.",
  file: videoFiles(["Muting", "Remove audio"], true),
  async run(input, _o, ctx) {
    return done(
      await perFile(input, ctx.signal, (f) => [
        {
          args: [
            "-i",
            "{in}",
            "-map",
            "0:v",
            "-c",
            "copy",
            "-an",
            "-map_metadata",
            "0",
            "-movflags",
            "+faststart",
            "{out}",
          ],
          out: f.name.toLowerCase().endsWith(".webm") ? "{stem}-silent.webm" : "{stem}-silent.mp4",
        },
      ]),
    );
  },
  examples: checked("an MP4 comes out with no audio stream", "a WebM stays WebM", "a song is refused"),
};
export default def;
