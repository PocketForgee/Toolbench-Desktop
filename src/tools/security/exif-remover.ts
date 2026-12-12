import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

type Opt = { keepIcc: boolean };

// The work is Rust (crates/engine/src/meta.rs), lossless: only metadata blocks are dropped.
const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "exif-remover",
  name: "EXIF Remover",
  category: "Security",
  template: "file",
  keywords: [
    "remove exif",
    "remove location from photo",
    "strip metadata",
    "photo privacy",
    "delete gps from photo",
    "clean photo",
  ],
  io: { in: "image[]", out: "image[]" },
  platforms: ["windows", "android"],
  about:
    "Removes location, camera, serial numbers, dates, comments and edit history from photos without re-compressing them: the picture stays byte-for-byte the same. Orientation is kept so photos stay upright.",
  file: {
    accept: ["image/jpeg", "image/png", "image/webp"],
    exts: ["jpg", "jpeg", "png", "webp"],
    reject: "Not a photo. Pick JPG, PNG or WebP.",
    noun: ["photo", "photos"],
    verb: ["Cleaning", "Clean"],
    hint: "JPG, PNG or WebP. Pick as many as you like.",
    hand: "cleaned on this phone",
    thumbs: true,
  },
  options: {
    defaults: { keepIcc: true },
    fields: [
      {
        key: "keepIcc",
        label: "Keep the color profile",
        type: "toggle",
        hint: "It holds no personal details and keeps colors right",
      },
    ],
  },
  run(input, o, ctx) {
    return runJob("exif-remover", input, { keepIcc: o.keepIcc !== false }, ctx.signal);
  },
  examples: [
    {
      name: "a JPEG loses GPS and a comment, keeps its pixels and orientation (engine test jpeg_loses_gps_and_comments_but_keeps_pixels_and_orientation)",
      input: { files: [] },
    },
    {
      name: "edge: PNG text chunks go and the rest is byte-identical (engine test png_text_chunks_go)",
      input: { files: [] },
    },
    { name: "invalid: a text file is refused with 'Not a photo' (engine test junk_is_refused)", input: { files: [] } },
  ],
};
export default def;
