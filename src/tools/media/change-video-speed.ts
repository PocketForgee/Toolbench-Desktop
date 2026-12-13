import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import {
  atempo,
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

type Opt = { speed: number; sound: "keep" | "mute" };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "change-video-speed",
  name: "Change Video Speed",
  category: "Media",
  template: "file",
  keywords: ["speed up video", "slow motion", "timelapse", "fast forward video", "2x video"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Speed a video up (2× for a quick tour, 8× for a timelapse) or slow it down (0.5× for slow motion). The sound changes speed with it and keeps its pitch, or can be muted.",
  file: videoFiles(["Changing speed", "Change speed"], true),
  options: {
    defaults: { speed: 2, sound: "keep" },
    fields: [
      {
        key: "speed",
        label: "Speed",
        type: "chips",
        choices: [
          [0.25, "0.25×"],
          [0.5, "0.5×"],
          [0.75, "0.75×"],
          [1.5, "1.5×"],
          [2, "2×"],
          [4, "4×"],
          [8, "8×"],
        ],
      },
      {
        key: "sound",
        label: "Sound",
        type: "segmented",
        choices: [
          ["keep", "Keep, same pitch"],
          ["mute", "Mute"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const s = +o.speed;
    if (!(s >= 0.25 && s <= 8) || s === 1) throw new ToolError("Pick a speed.");
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const [w, h] = shownSize(p);
        const rate = fps(videoStream(p)?.avg_frame_rate) ?? 30;
        const keep = o.sound === "keep" && !!audioStream(p);
        // Faster than 2× drops frames to the original rate rather than doubling it.
        const filters = [`setpts=PTS/${s}`, ...(s > 1 ? [`fps=${Math.min(rate * s, 60)}`] : [])];
        return [
          {
            ...videoJob({
              filters,
              afilters: atempo(s),
              audio: keep ? "keep" : "none",
              kbps: kbpsFor(w, h, rate),
              out: `{stem}-${s}x.mp4`,
            }),
            duration: seconds(p) / s,
          },
        ];
      }),
    );
  },
  examples: checked("2× halves a 3 s clip", "0.5× doubles it with the sound slowed", "1× is refused"),
};
export default def;
