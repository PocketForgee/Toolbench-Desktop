import type { FileJob, FileResult, ToolDef } from "../../core/types";
import compressor from "./image-compressor";

type Opt = { quality: number; format: "jpg" | "webp" | "png"; maxSide: number };

// The same Rust job as Image Compressor (mozjpeg, libwebp, oxipng), set up for whole folders.
const def: ToolDef<FileJob, FileResult, Opt> = {
  ...(compressor as ToolDef<FileJob, FileResult, Opt>),
  id: "batch-compressor",
  name: "Batch Compressor",
  keywords: ["compress many photos", "bulk image compressor", "shrink photo folder", "reduce size of all images"],
  about:
    "Shrink a whole batch of photos at once: each is resized to a sensible size and re-encoded, and camera and location details are removed. Every file shows its before and after size.",
  options: {
    ...compressor.options!,
    defaults: { quality: 72, format: "jpg", maxSide: 1920 },
  } as ToolDef<FileJob, FileResult, Opt>["options"],
};
export default def;
