import { PLATFORM } from "../../core/catalog";
import { fmtBytes } from "../../core/format";
import { ToolError, type FileJob, type FileProgress, type FileResult, type ToolDef } from "../../core/types";
import {
  audioStream,
  checked,
  done,
  media,
  perFile,
  seconds,
  shownSize,
  videoFiles,
  videoJob,
  type MediaJob,
  type Probe,
} from "../_lib/media";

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
    const probes: Probe[] = [];
    const jobFor = (p: Probe, shrink = 1): MediaJob => {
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
      const s = Math.min(1, max) * shrink;
      const [nw, nh] = [Math.round((w * s) / 2) * 2, Math.round((h * s) / 2) * 2];
      const job = videoJob({ filters: s < 1 ? [`scale=${nw}:${nh}`] : [], kbps: v, out: `{stem}-${mb}MB.mp4` });
      const i = job.args.indexOf("128k");
      if (i > 0) job.args[i] = a ? `${a}k` : "128k";
      // Hard-cap the bitrate so the encoder can't overshoot the limit.
      for (const side of [job.hw, job.alt, job.sw]) {
        if (!side) continue;
        const b = side.indexOf("-b:v");
        side.splice(b, 2, "-b:v", `${v}k`, "-maxrate", `${v}k`, "-bufsize", `${v * 2}k`);
      }
      return job;
    };
    const r = await perFile(input, ctx.signal, (_f, p, i) => [jobFor((probes[i] = p))]);
    // Windows' own encoder treats the bitrate as a wish: a file still over the limit is made again, smaller.
    const limit = mb * 1024 * 1024;
    const big: string[] = [];
    for (const [k, first] of PLATFORM === "windows" ? r.outputs.entries() : []) {
      let out = first;
      for (let shrink = 1, tries = 0; out.size > limit && tries < 3; tries++) {
        shrink *= Math.max(0.3, Math.sqrt(limit / out.size) * 0.9);
        // The bar starts over for each new try.
        const onFile = (q: FileProgress) => input.onFile?.({ ...q, index: Number.MAX_SAFE_INTEGER });
        const files = [input.files[out.index]!];
        const again = await media({ files, onFile }, jobFor(probes[out.index]!, shrink), ctx.signal);
        if (!again.outputs[0]) break;
        r.outputs[k] = out = { ...again.outputs[0], index: out.index };
      }
      if (out.size > limit)
        big.push(`${out.name} is ${fmtBytes(out.size)}, over ${mb} MB. Trim the video to get below.`);
    }
    const end = done(r);
    return big.length ? { ...end, text: [...big, end.text].filter(Boolean).join(" ") } : end;
  },
  examples: checked(
    "a 3 s clip at 8 MB lands under 8 MB",
    "a long video for a tiny limit is refused with why",
    "no limit is refused",
  ),
};
export default def;
