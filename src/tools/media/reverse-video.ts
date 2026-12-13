import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import {
  audioStream,
  checked,
  done,
  fps,
  kbpsFor,
  perFile,
  seconds,
  shownSize,
  videoFiles,
  videoJob,
  videoStream,
} from "../_lib/media";

type Opt = { sound: "reverse" | "mute" };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "reverse-video",
  name: "Reverse Video",
  category: "Media",
  template: "file",
  keywords: ["reverse video", "play backwards", "rewind effect", "backwards clip", "boomerang"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Play a clip backwards: a dive out of the pool, spilt water jumping back. Every frame is held in memory to reverse it, so clips are limited to 30 seconds (and 15 s above 1080p).",
  file: videoFiles(["Reversing", "Reverse"], true),
  options: {
    defaults: { sound: "mute" },
    fields: [
      {
        key: "sound",
        label: "Sound",
        type: "segmented",
        choices: [
          ["mute", "Mute"],
          ["reverse", "Reverse it too"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const [w, h] = shownSize(p);
        const limit = w * h > 1920 * 1080 ? 15 : 30;
        if (seconds(p) > limit) throw new ToolError(`Longer than ${limit} s: trim it first with Trim Video.`);
        const keep = o.sound === "reverse" && !!audioStream(p);
        return [
          videoJob({
            filters: ["reverse"],
            afilters: ["areverse"],
            audio: keep ? "keep" : "none",
            kbps: kbpsFor(w, h, fps(videoStream(p)?.avg_frame_rate) ?? 30),
            out: "{stem}-reversed.mp4",
          }),
        ];
      }),
    );
  },
  examples: checked(
    "a 3 s clip plays backwards, still 3 s",
    "the sound can be reversed too",
    "clips over 30 s are refused",
  ),
};
export default def;
