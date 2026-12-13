import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { AUDIO_EXTS, IMAGE_EXTS, checked, done, h264, media } from "../_lib/media";

type Opt = { seconds: number; transition: string; shape: "16:9" | "9:16" | "1:1"; fill: "black" | "blur" };

const SIZES = { "16:9": [1280, 720], "9:16": [720, 1280], "1:1": [1080, 1080] } as const;
const T = 0.8;

/** Pictures held `secs` each, joined by xfade; optional music ([n]) trimmed to fit and faded out. */
export function slideshowGraph(
  n: number,
  w: number,
  h: number,
  secs: number,
  transition: string,
  fill: Opt["fill"],
  music: boolean,
) {
  const fit =
    fill === "blur"
      ? (i: number) =>
          `[${i}:v]split[b${i}][f${i}];[b${i}]scale=${w / 8}:${h / 8}:force_original_aspect_ratio=increase,crop=${w / 8}:${h / 8},gblur=sigma=4,scale=${w}:${h}[bg${i}];[f${i}]scale=${w}:${h}:force_original_aspect_ratio=decrease[fg${i}];[bg${i}][fg${i}]overlay=(W-w)/2:(H-h)/2,setsar=1,fps=30,format=yuv420p[s${i}]`
      : (i: number) =>
          `[${i}:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30,format=yuv420p[s${i}]`;
  const parts = Array.from({ length: n }, (_, i) => fit(i));
  let last = "s0";
  for (let i = 1; i < n; i++) {
    const out = i === n - 1 ? "v" : `x${i}`;
    parts.push(
      `[${last}][s${i}]xfade=transition=${transition}:duration=${T}:offset=${(i * (secs - T)).toFixed(3)}[${out}]`,
    );
    last = out;
  }
  if (n === 1) parts.push("[s0]null[v]");
  const total = n * secs - (n - 1) * T;
  if (music)
    parts.push(
      `[${n}:a:0]atrim=duration=${total.toFixed(3)},afade=t=out:st=${Math.max(0, total - 2).toFixed(3)}:d=2[a]`,
    );
  return { graph: parts.join(";"), total };
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "photo-slideshow-maker",
  name: "Photo Slideshow Maker",
  category: "Media",
  template: "file",
  keywords: ["slideshow", "photos to video", "picture video with music", "memories video", "birthday slideshow"],
  io: { in: "image[]", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Turn photos into a video with smooth transitions, and a song under it if you add one (put it last). Pictures of any shape are fitted over black or a blurred copy of themselves.",
  file: {
    accept: ["image/*", "audio/*"],
    exts: [...IMAGE_EXTS, ...AUDIO_EXTS.filter((e) => !["mp4", "mkv", "webm", "mov", "3gp"].includes(e))],
    reject: "Pick photos, and a song if you like.",
    noun: ["file", "files"],
    verb: ["Making video", "Make slideshow"],
    hint: "Photos in order; a song last, if you want music.",
    hand: "made on this phone",
    many: true,
    ordered: true,
    thumbs: true,
  },
  options: {
    defaults: { seconds: 3, transition: "fade", shape: "16:9", fill: "blur" },
    fields: [
      { key: "seconds", label: "Each photo shows for (s)", type: "slider", min: 1.5, max: 10, step: 0.5 },
      {
        key: "transition",
        label: "Transition",
        type: "chips",
        choices: [
          ["fade", "Fade"],
          ["slideleft", "Slide"],
          ["wipeleft", "Wipe"],
          ["circleopen", "Circle"],
          ["dissolve", "Dissolve"],
          ["zoomin", "Zoom"],
        ],
      },
      {
        key: "shape",
        label: "Shape",
        type: "segmented",
        choices: [
          ["16:9", "16:9"],
          ["9:16", "9:16"],
          ["1:1", "Square"],
        ],
      },
      {
        key: "fill",
        label: "Around each photo",
        type: "segmented",
        choices: [
          ["blur", "Blurred copy"],
          ["black", "Black"],
        ],
      },
    ],
  },
  async run(input, o, ctx) {
    const ext = (n: string) => n.split(".").pop()?.toLowerCase() ?? "";
    const pics = input.files.filter((f) => IMAGE_EXTS.includes(ext(f.name)));
    const songs = input.files.filter((f) => !IMAGE_EXTS.includes(ext(f.name)));
    if (pics.length < 2) throw new ToolError("Pick at least two photos.");
    if (pics.length > 150) throw new ToolError("150 photos at most.");
    if (songs.length > 1) throw new ToolError("Pick one song at most.");
    const [w, h] = SIZES[o.shape] ?? SIZES["16:9"];
    const secs = Math.max(1.5, Math.min(10, +o.seconds || 3));
    const tr = ["fade", "slideleft", "wipeleft", "circleopen", "dissolve", "zoomin"].includes(o.transition)
      ? o.transition
      : "fade";
    const { graph, total } = slideshowGraph(pics.length, w, h, secs, tr, o.fill, !!songs.length);
    const files = [...pics, ...songs];
    const args = [
      ...pics.flatMap((_, i) => ["-loop", "1", "-framerate", "30", "-t", String(secs), "-i", `{in${i}}`]),
      ...(songs.length ? ["-i", `{in${pics.length}}`] : []),
      "-filter_complex",
      graph,
      "-map",
      "[v]",
      ...(songs.length ? ["-map", "[a]", "-c:a", "aac", "-b:a", "192k"] : []),
      "{v}",
      "-t",
      total.toFixed(3),
      "-movflags",
      "+faststart",
      "{out}",
    ];
    return done(
      await media(
        { files, onFile: input.onFile },
        { args, out: "slideshow.mp4", each: false, duration: total, ...h264(w * h > 1e6 ? 5000 : 3500) },
        ctx.signal,
      ),
    );
  },
  examples: checked(
    "two photos at 3 s with a fade make 5.2 s",
    "a song is trimmed to the slideshow and faded",
    "one photo is refused",
  ),
};
export default def;
