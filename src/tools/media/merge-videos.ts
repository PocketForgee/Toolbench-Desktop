import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import {
  audioStream,
  checked,
  done,
  fps,
  h264,
  kbpsFor,
  media,
  probeAll,
  seconds,
  shownSize,
  videoFiles,
  videoStream,
} from "../_lib/media";

type Opt = { size: "first" | "1080" | "720" };

/** Every clip fitted to one frame and rate; clips without sound get silence so the joined audio stays in step. */
export function mergeGraph(clips: { sound: boolean; secs: number }[], w: number, h: number, rate: number) {
  const parts = clips.flatMap((c, i) => [
    `[${i}:v:0]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=${rate},format=yuv420p[v${i}]`,
    c.sound
      ? `[${i}:a:0]aformat=sample_rates=48000:channel_layouts=stereo[a${i}]`
      : `anullsrc=r=48000:cl=stereo,atrim=duration=${c.secs.toFixed(3)}[a${i}]`,
  ]);
  const ins = clips.map((_, i) => `[v${i}][a${i}]`).join("");
  return [...parts, `${ins}concat=n=${clips.length}:v=1:a=1[v][a]`].join(";");
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "merge-videos",
  name: "Merge Videos",
  category: "Media",
  template: "file",
  keywords: ["join videos", "combine clips", "merge mp4", "video joiner", "put videos together"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Join clips into one video, in the order you set. Clips of different sizes or shapes are fitted into one frame with black bars, so phone and camera clips can be mixed.",
  file: { ...videoFiles(["Joining", "Merge"], true), many: true, ordered: true },
  options: {
    defaults: { size: "first" },
    fields: [
      {
        key: "size",
        label: "Frame size",
        type: "segmented",
        choices: [
          ["first", "Same as the first clip"],
          ["1080", "1080p"],
          ["720", "720p"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    if (input.files.length < 2) throw new ToolError("Pick at least two clips.");
    const probes = await probeAll(input.files, ctx.signal);
    const bad = probes.findIndex((p) => p.probe.error || !videoStream(p.probe));
    if (bad >= 0) throw new ToolError(`${input.files[bad]!.name}: not a video this can read.`);
    const [fw, fh] = shownSize(probes[0]!.probe);
    const target = o.size === "first" ? Math.min(fw, fh) : +o.size;
    const k = target / Math.min(fw, fh);
    const [w, h] = [Math.round((fw * k) / 2) * 2, Math.round((fh * k) / 2) * 2];
    const rate = Math.min(60, Math.round(fps(videoStream(probes[0]!.probe)?.avg_frame_rate) ?? 30));
    const clips = probes.map((p) => ({ sound: !!audioStream(p.probe), secs: seconds(p.probe) }));
    const args = [
      ...input.files.flatMap((_, i) => ["-i", `{in${i}}`]),
      "-filter_complex",
      mergeGraph(clips, w, h, rate),
      "-map",
      "[v]",
      "-map",
      "[a]",
      "{v}",
      "-c:a",
      "aac",
      "-b:a",
      "160k",
      "-movflags",
      "+faststart",
      "{out}",
    ];
    const total = clips.reduce((s, c) => s + c.secs, 0);
    return done(
      await media(
        input,
        { args, out: "merged.mp4", each: false, duration: total, ...h264(kbpsFor(w, h, rate)) },
        ctx.signal,
      ),
    );
  },
  examples: checked(
    "a 3 s and a 2 s clip make 5 s",
    "a 640×360 clip joins a 320×240 one with bars",
    "one clip is refused",
  ),
};
export default def;
