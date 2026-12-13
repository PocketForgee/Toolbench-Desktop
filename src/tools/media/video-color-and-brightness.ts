import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { checked, done, fps, kbpsFor, perFile, shownSize, videoFiles, videoJob, videoStream } from "../_lib/media";

type Opt = { brightness: number; contrast: number; saturation: number; warmth: number };

/** LGPL filters only (eq is GPL): brightness and contrast on the luma curve, saturation by hue, warmth by mixing channels. */
export function grade(o: Opt) {
  const f: string[] = [];
  const b = (+o.brightness || 0) * 1.28;
  const c = 1 + (+o.contrast || 0) / 100;
  if (b || c !== 1) f.push(`lutyuv=y='clip((val-128)*${c.toFixed(3)}+128+${b.toFixed(1)},16,235)'`);
  const s = 1 + (+o.saturation || 0) / 100;
  if (s !== 1) f.push(`hue=s=${s.toFixed(3)}`);
  const w = (+o.warmth || 0) / 400;
  if (w) f.push(`colorchannelmixer=rr=${(1 + w).toFixed(3)}:bb=${(1 - w).toFixed(3)}`);
  return f;
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "video-color-and-brightness",
  name: "Video Color & Brightness",
  category: "Media",
  template: "file",
  keywords: ["brighten video", "dark video fix", "video contrast", "saturation", "color correct video", "warm video"],
  io: { in: "video", out: "video" },
  platforms: ["windows", "android"],
  about:
    "Brighten a dark video, add contrast to a flat one, make colours richer or muted, warmer or cooler. Applied to every frame.",
  file: videoFiles(["Adjusting", "Apply"], true),
  options: {
    defaults: { brightness: 10, contrast: 10, saturation: 15, warmth: 0 },
    fields: [
      {
        key: "brightness",
        label: "Brightness",
        type: "slider",
        min: -50,
        max: 50,
        step: 1,
        ends: ["Darker", "Brighter"],
      },
      { key: "contrast", label: "Contrast", type: "slider", min: -50, max: 50, step: 1, ends: ["Flatter", "Punchier"] },
      { key: "saturation", label: "Colour", type: "slider", min: -100, max: 100, step: 5, ends: ["Grey", "Vivid"] },
      { key: "warmth", label: "Warmth", type: "slider", min: -50, max: 50, step: 5, ends: ["Cooler", "Warmer"] },
    ],
  },
  async run(input, o, ctx) {
    const filters = grade(o);
    if (!filters.length) throw new ToolError("Move a slider first: everything is at 0.");
    return done(
      await perFile(input, ctx.signal, (_f, p) => {
        const [w, h] = shownSize(p);
        return [
          videoJob({
            filters,
            kbps: kbpsFor(w, h, fps(videoStream(p)?.avg_frame_rate) ?? 30),
            out: "{stem}-graded.mp4",
          }),
        ];
      }),
    );
  },
  examples: checked(
    "brighter and more colourful",
    "saturation −100 makes black and white",
    "all sliders at 0 is refused",
  ),
};
export default def;
