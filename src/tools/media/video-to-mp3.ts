import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { audioStream, checked, done, perFile, videoFiles } from "../_lib/media";

type Opt = { kbps: number };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "video-to-mp3",
  name: "Video to MP3",
  category: "Media",
  template: "file",
  keywords: ["mp4 to mp3", "video to audio", "convert video to mp3", "music from video", "whatsapp video to mp3"],
  io: { in: "video", out: "audio" },
  platforms: ["windows", "android"],
  about:
    "Turn a video's sound into an MP3 that plays everywhere: in cars, on old players, as a ringtone. Pick the quality; 192 kb/s suits music.",
  file: videoFiles(["Converting", "Make MP3"], true),
  options: {
    defaults: { kbps: 192 },
    fields: [
      {
        key: "kbps",
        label: "Quality",
        type: "segmented",
        choices: [
          [128, "128 kb/s"],
          [192, "192 kb/s"],
          [320, "320 kb/s"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const k = [128, 192, 320].includes(+o.kbps) ? +o.kbps : 192;
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        if (!audioStream(p)) throw new ToolError("This video has no sound.");
        return [
          {
            args: ["-i", "{in}", "-map", "0:a:0", "-map_metadata", "0", "-c:a", "libmp3lame", "-b:a", `${k}k`, "{out}"],
            out: "{stem}.mp3",
          },
        ];
      }),
    );
  },
  examples: checked(
    "a 3 s MP4 gives a 3 s MP3",
    "320 kb/s for the best quality",
    "a silent video says it has no sound",
  ),
};
export default def;
