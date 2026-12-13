import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import {
  checked,
  done,
  fps,
  kbpsFor,
  perFile,
  shownSize,
  videoFiles,
  videoJob,
  videoStream,
  EVEN,
} from "../_lib/media";

type Opt = { to: "mp4" | "webm" };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "video-converter-webm-mp4",
  name: "Video Converter (WebM / MP4)",
  category: "Media",
  template: "file",
  keywords: ["webm to mp4", "mp4 to webm", "mkv to mp4", "mov to mp4", "convert video format"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Convert videos to MP4 (H.264, plays on every phone, TV and computer) or to WebM (VP9 and Opus, for websites). MOV, MKV, AVI and 3GP are read too. WebM encoding is slow on phones.",
  file: videoFiles(["Converting", "Convert"], true, "MP4, MOV, WebM, MKV, AVI or 3GP."),
  options: {
    defaults: { to: "mp4" },
    fields: [
      {
        key: "to",
        label: "Convert to",
        type: "segmented",
        choices: [
          ["mp4", "MP4"],
          ["webm", "WebM"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    if (o.to !== "mp4" && o.to !== "webm") throw new ToolError("Pick MP4 or WebM.");
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const [w, h] = shownSize(p);
        const kbps = kbpsFor(w, h, fps(videoStream(p)?.avg_frame_rate) ?? 30);
        if (o.to === "mp4") return [videoJob({ kbps, out: "{stem}.mp4" })];
        return [
          {
            args: [
              "-i",
              "{in}",
              "-map",
              "0:v:0",
              "-map",
              "0:a:0?",
              "-vf",
              `${EVEN},setsar=1`,
              "-c:v",
              "libvpx-vp9",
              "-b:v",
              `${Math.round(kbps * 0.7)}k`,
              "-deadline",
              "realtime",
              "-cpu-used",
              "8",
              "-row-mt",
              "1",
              "-c:a",
              "libopus",
              "-b:a",
              "128k",
              "{out}",
            ],
            out: "{stem}.webm",
          },
        ];
      }),
    );
  },
  examples: checked("an MP4 becomes a VP9 WebM", "a WebM becomes an H.264 MP4", "a picture is refused"),
};
export default def;
