// One-photo-in, one-photo-out tools as data: each names the engine steps (crates/engine/src/ops.rs) its options
// make, and this builds the file tool around them. The pixels are tested in Rust (`cargo test -p engine ops`).
import { runJob } from "../../core/jobs";
import { colorOpt, hex } from "./color";
import {
  ToolError,
  type Category,
  type FileJob,
  type FileResult,
  type FileSpec,
  type OptionField,
  type StageSpec,
  type ToolDef,
} from "../../core/types";
import { pct1, ratioOf, ratioRect } from "../../templates/stagebox";

export type Op = { op: string } & Record<string, unknown>;
export type OutFormat = "same" | "jpg" | "png" | "webp" | "bmp" | "gif" | "ico" | "tiff" | "avif";

/** What the engine reads, besides the steps. */
export interface Encode {
  format?: OutFormat;
  quality?: number;
  /** Behind transparency for formats without it. */
  bg?: string;
  dpi?: number;
  targetKb?: number;
}

export const IMAGE_EXTS = ["jpg", "jpeg", "png", "webp", "gif", "bmp", "ico", "tif", "tiff"];
const IMAGE_MIME = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/x-icon", "image/tiff"];

export const FORMAT_FIELD: OptionField = {
  key: "format",
  label: "Save as",
  type: "segmented",
  choices: [
    ["same", "Same"],
    ["jpg", "JPG"],
    ["png", "PNG"],
    ["webp", "WebP"],
  ],
};

interface Meta<Opt> {
  id: string;
  name: string;
  keywords: string[];
  about: string;
  category?: Category;
  options?: { defaults: Opt; fields: OptionField[] };
  /** The engine steps for these options (for the "image-ops" job). Async when the app draws something first. */
  ops?: (o: Opt) => Op[] | Promise<Op[]>;
  /** Another engine job instead of "image-ops", and how to word what it found. */
  job?: { tool: string; opts: (o: Opt) => object; text?: (text: string, o: Opt) => string };
  /** Format and the rest; defaults to the `format` option, else the input's format. */
  encode?: (o: Opt) => Encode;
  /** Added to each output name: "photo-gray.jpg". */
  suffix: string;
  /** Input types, if not every picture. */
  file?: Partial<FileSpec>;
  /** What the engine tests check, for the catalog's examples. */
  checks?: [string, string, string];
  /** The preview window's box or turn (templates/Stage.tsx). */
  stage?: StageSpec<Opt>;
}

export function imageTool<Opt extends object = Record<string, never>>(m: Meta<Opt>): ToolDef<FileJob, FileResult, Opt> {
  const [a, b, c] = m.checks ?? [
    "the result re-decodes at the expected size (engine test)",
    "edge: transparency is kept in PNG and WebP, and made white in JPG (engine test)",
    "invalid: a file that isn't a picture is skipped with a clear message (engine test)",
  ];
  return {
    id: m.id,
    name: m.name,
    category: m.category ?? "Images",
    template: "file",
    keywords: m.keywords,
    io: { in: "image[]", out: "image[]" },
    platforms: ["windows", "android"],
    about: m.about,
    file: {
      accept: IMAGE_MIME,
      exts: IMAGE_EXTS,
      reject: "Not a picture. Pick JPG, PNG, WebP, GIF, BMP, TIFF or ICO.",
      noun: ["photo", "photos"],
      verb: ["Working on", "Done"],
      hint: "JPG, PNG, WebP, GIF, BMP or TIFF. Pick as many as you like.",
      hand: "done on this phone",
      thumbs: true,
      ...m.file,
    },
    options: m.options as ToolDef<FileJob, FileResult, Opt>["options"],
    stage: m.stage,
    async run(input, opts, ctx) {
      const o = opts as Opt & { format?: OutFormat };
      if (m.job) {
        const r = await runJob(m.job.tool, input, m.job.opts(o), ctx.signal);
        return m.job.text && r.text != null ? { ...r, text: m.job.text(r.text, o) } : r;
      }
      const enc = m.encode?.(o) ?? { format: o.format ?? "same" };
      const ops = (await m.ops?.(o)) ?? [];
      return runJob("image-ops", input, { ops, quality: 85, ...enc, suffix: m.suffix }, ctx.signal);
    },
    examples: [
      { name: a, input: { files: [] } },
      { name: b, input: { files: [] } },
      { name: c, input: { files: [] } },
    ],
  };
}

/** A 0–100 slider as a 0–1 amount. */
export const pct = (v: unknown, fallback = 50) => (typeof v === "number" && Number.isFinite(v) ? v : fallback) / 100;

/** Any CSS colour option as the engine's #rrggbb. */
export const hex6 = (v: unknown, what = "colour") => hex({ ...colorOpt(v, what), a: 1 });

export const QUALITY_FIELD: OptionField = {
  key: "quality",
  label: "Quality",
  type: "slider",
  min: 30,
  max: 100,
  ends: ["Smaller file", "Sharper photo"],
};

/** "16:9" → the engine's crop-to-shape step. */
export function ratioOp(ratio: unknown, focus: unknown = "center"): Op {
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(ratio));
  if (!m) throw new ToolError("Pick a shape, like 1:1 or 16:9.");
  return { op: "ratio", w: Number(m[1]), h: Number(m[2]), focus: String(focus) };
}

/** A box on the photo as four sliders, in percent of the frame. */
export type BoxOpt = { x: number; y: number; w: number; h: number };
export const BOX_DEFAULTS: BoxOpt = { x: 35, y: 40, w: 30, h: 20 };
export const BOX_FIELDS: OptionField[] = [
  { key: "x", label: "Box from the left", type: "slider", min: 0, max: 99 },
  { key: "y", label: "Box from the top", type: "slider", min: 0, max: 99 },
  { key: "w", label: "Box width", type: "slider", min: 1, max: 100 },
  { key: "h", label: "Box height", type: "slider", min: 1, max: 100 },
];
/** The box in the preview window, dragged and resized there; hidden when the tool works on the whole photo. */
export const boxStage = <O extends BoxOpt & { where?: string }>(): StageSpec<O> => ({
  box: (o) => (o.where === "all" ? null : box(o)),
  set: (o, r) => ({ ...o, x: pct1(r.x), y: pct1(r.y), w: pct1(r.w), h: pct1(r.h) }),
});

/** The crop a "16:9" + focus option pair makes, drawn in the preview window. */
export const ratioStage = <O extends { ratio: string; focus?: string }>(): StageSpec<O> => ({
  box: (o, aspect) => {
    const r = ratioOf(o.ratio);
    return r ? ratioRect(aspect, r, o.focus) : null;
  },
});

export const box = (o: BoxOpt) => ({ x: o.x / 100, y: o.y / 100, w: o.w / 100, h: o.h / 100 });

/** The engine's per-file text ("## name" then lines) as [name, lines][]. */
export function perFile(text: string): [string, string[]][] {
  return text
    .split(/^## /m)
    .filter(Boolean)
    .map((block) => {
      const [name = "", ...rest] = block.split("\n");
      return [name, rest.filter((l) => l.trim() !== "")];
    });
}

/** Many photos in, one picture out (engine `layout::compose`): stitches, grids, sheets, mosaics. */
export function composeTool<Opt extends object>(
  m: Omit<Meta<Opt>, "ops" | "job" | "encode"> & {
    layout: (o: Opt) => object;
    encode: (o: Opt) => Encode;
    out: string;
  },
): ToolDef<FileJob, FileResult, Opt> {
  return imageTool<Opt>({
    ...m,
    file: { many: true, noun: ["photo", "photos"], hint: "Pick the photos in the order you want them.", ...m.file },
    job: {
      tool: "image-compose",
      opts: (o) => ({ ops: [], quality: 85, ...m.encode(o), layout: m.layout(o), name: m.out }),
    },
  });
}

/** One photo in, many pieces out (engine `layout::split`), after optional steps such as a crop to shape. */
export function splitTool<Opt extends object>(
  m: Omit<Meta<Opt>, "job" | "encode"> & {
    grid: (o: Opt) => { rows: number; cols: number };
    encode?: (o: Opt) => Encode;
  },
): ToolDef<FileJob, FileResult, Opt> {
  return imageTool<Opt>({
    ...m,
    job: {
      tool: "image-split",
      opts: (o) => ({
        ops: m.ops?.(o) ?? [],
        quality: 92,
        format: "same",
        ...m.encode?.(o),
        mode: "grid",
        ...m.grid(o),
      }),
    },
  });
}

export const OUT_FIELD: OptionField = {
  key: "format",
  label: "Save as",
  type: "segmented",
  choices: [
    ["jpg", "JPG"],
    ["png", "PNG"],
    ["webp", "WebP"],
  ],
};
