import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { audioStream, checked, done, perFile, seconds, shownSize, videoFiles, videoJob } from "../_lib/media";

type Opt = { mb: number };

/** Video bitrate (kb/s) that lands a `secs` long file at `mb`, after audio and 3% container overhead. */
export function budget(mb: number, secs: number, audioKbps: number) {
  const total = (mb * 8 * 1024 * 0.97) / secs;
  return Math.floor(total - audioKbps);
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "compress-video-to-target-size",
  name: "Compress Video to Target Size",
  category: "Media",
  template: "file",
  keywords: ["video under 16mb", "compress to size", "fit email limit", "whatsapp limit", "target file size"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Make a video fit a size limit, like 16 MB for WhatsApp or 25 MB for email. The bitrate is worked out from the length, and big frames are scaled down when the budget is tight. It lands at or just under the size.",
  file: videoFiles(["Compressing", "Fit to size"], true),
  options: {
    defaults: { mb: 16 },
    fields: [
      {
        key: "mb",
        label: "Size limit",
        type: "chips",
        choices: [
          [8, "8 MB"],
          [10, "10 MB"],
          [16, "16 MB"],
          [25, "25 MB"],
          [50, "50 MB"],
          [100, "100 MB"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const mb = +o.mb;
    if (!(mb > 0)) throw new ToolError("Pick a size limit.");
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const secs = seconds(p);
        const a = audioStream(p) ? 96 : 0;
        const v = budget(mb, secs, a);
        if (v < 100)
          throw new ToolError(
            `At ${secs.toFixed(0)} s long, ${mb} MB leaves too little for a watchable picture. Trim it first.`,
          );
        const [w, h] = shownSize(p);
        // Below ~0.05 bits per pixel H.264 falls apart: shrink the frame to match the budget.
        const max = Math.sqrt((v * 1000) / (30 * 0.05) / (w * h || 1));
        const s = Math.min(1, max);
        const [nw, nh] = [Math.round((w * s) / 2) * 2, Math.round((h * s) / 2) * 2];
        const job = videoJob({ filters: s < 1 ? [`scale=${nw}:${nh}`] : [], kbps: v, out: `{stem}-${mb}MB.mp4` });
        const i = job.args.indexOf("128k");
        if (i > 0) job.args[i] = a ? `${a}k` : "128k";
        // Hard-cap the bitrate so the encoder can't overshoot the limit.
        for (const side of [job.hw!, job.sw!]) {
          const b = side.indexOf("-b:v");
          side.splice(b, 2, "-b:v", `${v}k`, "-maxrate", `${v}k`, "-bufsize", `${v * 2}k`);
        }
        return [job];
      }),
    );
  },
  examples: checked(
    "a 3 s clip at 8 MB lands under 8 MB",
    "a long video for a tiny limit is refused with why",
    "no limit is refused",
  ),
};
export default def;
