import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, fps, kbpsFor, perFile, shownSize, videoFiles, videoJob, videoStream } from "../_lib/media";

type Opt = { turn: "none" | "cw" | "ccw" | "180"; flip: "none" | "h" | "v" };

const TURN = { none: [], cw: ["transpose=1"], ccw: ["transpose=2"], "180": ["hflip", "vflip"] } as const;

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "rotate-flip-video",
  name: "Rotate / Flip Video",
  category: "Media",
  template: "file",
  keywords: ["rotate video", "video sideways", "flip video", "mirror video", "turn video 90"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Fix a video filmed sideways or upside down, or mirror a selfie video. The picture is turned for real, so every player shows it the right way up.",
  file: videoFiles(["Rotating", "Rotate"], true),
  options: {
    defaults: { turn: "cw", flip: "none" },
    fields: [
      {
        key: "turn",
        label: "Turn",
        type: "segmented",
        choices: [
          ["none", "None"],
          ["ccw", "↺ 90°"],
          ["cw", "↻ 90°"],
          ["180", "180°"],
        ],
      },
      {
        key: "flip",
        label: "Mirror",
        type: "segmented",
        choices: [
          ["none", "None"],
          ["h", "Left ↔ right"],
          ["v", "Top ↕ bottom"],
        ],
      },
    ],
  },
  stage: {
    turn: (o) => ({
      deg: o.turn === "cw" ? 90 : o.turn === "ccw" ? -90 : o.turn === "180" ? 180 : 0,
      h: o.flip === "h",
      v: o.flip === "v",
    }),
  },
  async run(input, o, ctx) {
    const f = [...(TURN[o.turn] ?? []), ...(o.flip === "h" ? ["hflip"] : o.flip === "v" ? ["vflip"] : [])];
    if (!f.length) throw new ToolError("Pick a turn or a mirror.");
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const [w, h] = shownSize(p);
        return [
          videoJob({
            filters: f,
            kbps: kbpsFor(w, h, fps(videoStream(p)?.avg_frame_rate) ?? 30),
            out: "{stem}-rotated.mp4",
          }),
        ];
      }),
    );
  },
  examples: checked(
    "↻ 90° makes 320×240 into 240×320",
    "mirror only keeps the size",
    "no turn and no mirror is refused",
  ),
};
export default def;
