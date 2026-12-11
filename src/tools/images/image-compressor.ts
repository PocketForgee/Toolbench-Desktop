import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

type Opt = { quality: number; format: "jpg" | "webp" | "png"; maxSide: number };

// The work is Rust (crates/engine/src/image.rs): mozjpeg, libwebp, oxipng; tested by `cargo test -p engine`.
const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "image-compressor",
  name: "Image Compressor",
  category: "Images",
  template: "file",
  keywords: ["compress", "shrink", "reduce", "photo", "jpg", "png", "webp", "smaller", "size", "optimize"],
  io: { in: "image[]", out: "image[]" },
  platforms: ["windows", "android"],
  about: "Make photos smaller without visible loss. Location and camera details are removed.",
  file: {
    accept: ["image/jpeg", "image/png", "image/webp"],
    exts: ["jpg", "jpeg", "png", "webp"],
    reject: "Not a photo. Pick JPG, PNG or WebP.",
    noun: ["photo", "photos"],
    verb: ["Compressing", "Compress"],
    hint: "JPG, PNG or WebP. Pick as many as you like.",
    hand: "compressed on this phone",
    thumbs: true,
    estimate: true,
  },
  options: {
    defaults: { quality: 75, format: "jpg", maxSide: 0 },
    fields: [
      {
        key: "quality",
        label: "Quality",
        type: "slider",
        min: 30,
        max: 95,
        ends: ["Smaller file", "Sharper photo"],
        when: (o) => o.format !== "png",
      },
      {
        key: "format",
        label: "Format",
        type: "segmented",
        choices: [
          ["jpg", "JPG"],
          ["webp", "WebP"],
          ["png", "PNG"],
        ],
      },
      {
        key: "maxSide",
        label: "Longest side",
        type: "chips",
        choices: [
          [0, "Original"],
          [3840, "3840"],
          [2560, "2560"],
          [1920, "1920"],
          [1280, "1280"],
        ],
      },
    ],
  },
  run(input, opts, ctx) {
    return runJob("image-compressor", input, opts, ctx.signal);
  },
  examples: [
    {
      name: "a 640 × 480 photo at quality 75 comes back smaller as JPG, WebP and PNG (engine test)",
      input: { files: [] },
    },
    { name: "edge: EXIF rotation is applied; transparent PNG to JPG turns white (engine test)", input: { files: [] } },
    {
      name: "invalid: a text file is skipped with 'Not a photo'; a 100,000 px image is refused (engine test)",
      input: { files: [] },
    },
  ],
};
export default def;
