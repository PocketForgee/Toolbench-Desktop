// The photo-to-exact-size tools for social networks: one Rust job (engine image::canvas), many sizes.
import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, FileSpec, OptionField, ToolDef } from "../../core/types";

export type CanvasOpt = {
  mode: "cover" | "blur" | "contain";
  focus: "top" | "center" | "bottom";
  bg: string;
  format: "jpg" | "png";
  quality: number;
};

export const CANVAS_DEFAULTS: CanvasOpt = { mode: "cover", focus: "center", bg: "#ffffff", format: "jpg", quality: 88 };

export const CANVAS_FIELDS: OptionField[] = [
  {
    key: "mode",
    label: "Fit",
    type: "segmented",
    choices: [
      ["cover", "Crop to fill"],
      ["blur", "Whole, blurred sides"],
      ["contain", "Whole, on a color"],
    ],
  },
  {
    key: "focus",
    label: "Keep",
    type: "segmented",
    choices: [
      ["top", "Top"],
      ["center", "Middle"],
      ["bottom", "Bottom"],
    ],
    when: (o) => o.mode === "cover",
  },
  { key: "bg", label: "Background", type: "color", when: (o) => o.mode === "contain" },
  {
    key: "format",
    label: "Format",
    type: "segmented",
    choices: [
      ["jpg", "JPG"],
      ["png", "PNG"],
    ],
  },
  {
    key: "quality",
    label: "Quality",
    type: "slider",
    min: 60,
    max: 95,
    ends: ["Smaller file", "Sharper"],
    when: (o) => o.format !== "png",
  },
];

export const PHOTOS: FileSpec = {
  accept: ["image/jpeg", "image/png", "image/webp"],
  exts: ["jpg", "jpeg", "png", "webp"],
  reject: "Not a photo. Pick JPG, PNG or WebP.",
  noun: ["photo", "photos"],
  verb: ["Resizing", "Resize"],
  hint: "JPG, PNG or WebP. Pick as many as you like.",
  hand: "made on this phone",
  thumbs: true,
};

const clean = (o: Partial<CanvasOpt>): CanvasOpt => ({
  mode: o.mode === "blur" || o.mode === "contain" ? o.mode : "cover",
  focus: o.focus === "top" || o.focus === "bottom" ? o.focus : "center",
  bg: typeof o.bg === "string" && /^#[0-9a-f]{6}$/i.test(o.bg.trim()) ? o.bg.trim() : "#ffffff",
  format: o.format === "png" ? "png" : "jpg",
  quality: Number.isFinite(o.quality) ? Math.min(95, Math.max(60, Math.round(o.quality!))) : 88,
});

export const fitTo = (input: FileJob, w: number, h: number, o: Partial<CanvasOpt>, signal: AbortSignal) =>
  runJob("social-image", input, { width: w, height: h, ...clean(o) }, signal);

const EXAMPLES = (w: number, h: number) => [
  {
    name: `a 900 × 600 photo comes out exactly ${w} × ${h} in each fit and focus (engine test canvas_makes_the_exact_frame_in_every_mode)`,
    input: { files: [] },
  },
  { name: "edge: Whole, on a color leaves bands of that color (engine test)", input: { files: [] } },
  { name: "invalid: a text file is skipped with 'Not a photo' (engine test)", input: { files: [] } },
];

/** A tool for one fixed size. */
export function sizeTool(t: {
  id: string;
  name: string;
  w: number;
  h: number;
  about: string;
  keywords: string[];
  mode?: CanvasOpt["mode"];
}): ToolDef<FileJob, FileResult, CanvasOpt> {
  return {
    id: t.id,
    name: t.name,
    category: "Social",
    template: "file",
    keywords: t.keywords,
    io: { in: "image[]", out: "image[]" },
    platforms: ["windows", "android"],
    about: t.about,
    file: PHOTOS,
    options: { defaults: { ...CANVAS_DEFAULTS, mode: t.mode ?? "cover" }, fields: CANVAS_FIELDS },
    run: (input, o, ctx) => fitTo(input, t.w, t.h, o, ctx.signal),
    examples: EXAMPLES(t.w, t.h),
  };
}
export { EXAMPLES as canvasExamples };
