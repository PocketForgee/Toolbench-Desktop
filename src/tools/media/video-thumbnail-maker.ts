import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, fmtTime, parseTime, perFile, seconds, timeOr, videoFiles } from "../_lib/media";

type Opt = { at: string; pick: "time" | "best"; size: "full" | "1280" | "youtube"; format: "jpg" | "png" };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "video-thumbnail-maker",
  name: "Video Thumbnail Maker",
  category: "Media",
  template: "file",
  keywords: ["video thumbnail", "youtube thumbnail", "grab frame", "cover image from video", "poster frame"],
  io: { in: "video", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Save one frame as a thumbnail or cover: at a time you choose, or the most typical frame of the first part (skipping black and blurry ones). Sized for YouTube (1280×720) if you like.",
  file: videoFiles(["Grabbing", "Make thumbnail"], true),
  timeline: {
    point: (o) => (o.pick === "time" ? timeOr(o.at, null) : null),
    setPoint: (o, t) => ({ ...o, pick: "time", at: fmtTime(t) }),
  },
  options: {
    defaults: { at: "0:01", pick: "time", size: "full", format: "jpg" },
    fields: [
      {
        key: "pick",
        label: "Frame",
        type: "segmented",
        choices: [
          ["time", "At a time"],
          ["best", "Pick a good one"],
        ],
      },
      { key: "at", label: "At", type: "text", placeholder: "0:12", when: (o) => o.pick === "time" },
      {
        key: "size",
        label: "Size",
        type: "segmented",
        choices: [
          ["full", "Full"],
          ["1280", "1280 wide"],
          ["youtube", "YouTube 1280×720"],
        ],
      },
      {
        key: "format",
        label: "Save as",
        type: "segmented",
        choices: [
          ["jpg", "JPG"],
          ["png", "PNG"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const at = o.pick === "time" ? (parseTime(o.at) ?? 0) : 0;
    const size =
      o.size === "youtube"
        ? ["scale=1280:720:force_original_aspect_ratio=decrease", "pad=1280:720:(ow-iw)/2:(oh-ih)/2"]
        : o.size === "1280"
          ? ["scale=1280:-2"]
          : [];
    const ext = o.format === "png" ? "png" : "jpg";
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        if (at >= seconds(p)) throw new ToolError(`The video is only ${Math.floor(seconds(p))} s long.`);
        const vf = [...(o.pick === "best" ? ["thumbnail=100"] : []), ...size];
        return [
          {
            args: [
              "-ss",
              String(at),
              "-i",
              "{in}",
              "-map",
              "0:v:0",
              ...(vf.length ? ["-vf", vf.join(",")] : []),
              "-frames:v",
              "1",
              ...(ext === "jpg" ? ["-q:v", "2"] : []),
              "{out}",
            ],
            out: `{stem}-thumb.${ext}`,
          },
        ];
      }),
    );
  },
  examples: checked(
    "the frame at 0:01 at full size",
    "YouTube size pads to exactly 1280×720",
    "a time past the end is refused",
  ),
};
export default def;
