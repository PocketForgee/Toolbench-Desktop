import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { FORMAT_FIELD, audioFiles, audioJob, checked, done, perFile, seconds } from "../_lib/media";

type Opt = { format: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "reverse-audio",
  name: "Reverse Audio",
  category: "Media",
  template: "file",
  keywords: ["play backwards", "reverse song", "backmasking", "reverse sound effect", "backwards audio"],
  io: { in: "audio", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Play a recording backwards and save it. The whole recording is held in memory to reverse it, so files are limited to 20 minutes.",
  file: audioFiles(["Reversing", "Reverse"], true),
  options: { defaults: { format: "same" }, fields: [FORMAT_FIELD] },
  async run(input, o, ctx) {
    return done(
      await perFile(input, ctx.signal, (f, p) => {
        if (seconds(p) > 20 * 60) throw new ToolError("Longer than 20 minutes: cut it first with Audio Trimmer.");
        return [audioJob(f, o.format, "reversed", ["areverse"])];
      }),
    );
  },
  examples: checked("a rising sweep comes out falling", "a 20-minute limit keeps memory safe", "a photo is refused"),
};
export default def;
