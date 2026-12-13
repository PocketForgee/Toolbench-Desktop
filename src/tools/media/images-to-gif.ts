import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, media } from "../_lib/media";

type Opt = { seconds: number; width: number; fade: boolean };

/** One filter graph: every picture fitted to the same frame, held, joined, then one shared palette. */
export function slidesGraph(n: number, w: number, h: number, secs: number, fade: boolean) {
  const parts = Array.from({ length: n }, (_, i) => {
    const fit = `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=white,setsar=1,fps=10`;
    const f = fade ? `,fade=t=in:st=0:d=0.3` : "";
    return `[${i}:v]${fit},trim=duration=${secs}${f}[s${i}]`;
  });
  const join = `${Array.from({ length: n }, (_, i) => `[s${i}]`).join("")}concat=n=${n}:v=1:a=0,split[a][b]`;
  return [...parts, join, "[a]palettegen=stats_mode=full[p]", "[b][p]paletteuse=dither=sierra2_4a[g]"].join(";");
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "images-to-gif",
  name: "Images to GIF",
  category: "Media",
  template: "file",
  keywords: ["pictures to gif", "photos to animated gif", "gif from images", "make gif slideshow", "frames to gif"],
  io: { in: "image[]", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Make a looping GIF from photos or drawings, in the order you set. Pictures of different shapes are fitted on white, and each shows for the time you choose.",
  file: {
    accept: ["image/*"],
    exts: ["jpg", "jpeg", "png", "webp", "gif", "bmp"],
    reject: "Not a picture. Pick JPG, PNG or WebP.",
    noun: ["picture", "pictures"],
    verb: ["Making GIF", "Make GIF"],
    hint: "Two or more pictures, in order.",
    hand: "made on this phone",
    many: true,
    ordered: true,
    thumbs: true,
  },
  options: {
    defaults: { seconds: 1, width: 480, fade: false },
    fields: [
      { key: "seconds", label: "Each picture shows for (s)", type: "slider", min: 0.2, max: 5, step: 0.1 },
      {
        key: "width",
        label: "Width",
        type: "chips",
        choices: [
          [320, "320"],
          [480, "480"],
          [640, "640"],
          [800, "800"],
        ],
      },
      { key: "fade", label: "Fade between pictures", type: "toggle" },
    ],
  },
  async run(input, o, ctx) {
    const n = input.files.length;
    if (n < 2) throw new ToolError("Pick at least two pictures.");
    if (n > 100) throw new ToolError("100 pictures at most.");
    const w = +o.width || 480;
    const h = Math.round((w * 3) / 4 / 2) * 2;
    const secs = Math.max(0.2, Math.min(5, +o.seconds || 1));
    const args = [
      ...input.files.flatMap((_, i) => ["-loop", "1", "-t", String(secs), "-i", `{in${i}}`]),
      "-filter_complex",
      slidesGraph(n, w, h, secs, !!o.fade),
      "-map",
      "[g]",
      "-loop",
      "0",
      "{out}",
    ];
    return done(await media(input, { args, out: "animation.gif", each: false, duration: n * secs }, ctx.signal));
  },
  examples: checked(
    "two pictures at 1 s make a 2 s GIF",
    "different shapes are fitted on white",
    "one picture is refused",
  ),
};
export default def;
