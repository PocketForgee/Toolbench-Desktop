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
  type ToolDef,
} from "../../core/types";

export type Op = { op: string } & Record<string, unknown>;
export type OutFormat = "same" | "jpg" | "png" | "webp" | "bmp" | "gif" | "ico" | "tiff";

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
  /** The engine steps for these options. */
  ops: (o: Opt) => Op[];
  /** Format and the rest; defaults to the `format` option, else the input's format. */
  encode?: (o: Opt) => Encode;
  /** Added to each output name: "photo-gray.jpg". */
  suffix: string;
  /** Input types, if not every picture. */
  file?: Partial<FileSpec>;
  /** What the engine tests check, for the catalog's examples. */
  checks?: [string, string, string];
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
    run(input, opts, ctx) {
      const o = opts as Opt & { format?: OutFormat };
      const enc = m.encode?.(o) ?? { format: o.format ?? "same" };
      return runJob("image-ops", input, { ops: m.ops(o), quality: 85, ...enc, suffix: m.suffix }, ctx.signal);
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
