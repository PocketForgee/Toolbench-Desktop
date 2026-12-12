import type { FileJob, FileResult, ToolDef } from "../../core/types";
import exifRemover from "../security/exif-remover";

// The same lossless Rust job as EXIF Remover (crates/engine/src/meta.rs); here the colour profile goes too by default.
const def: ToolDef<FileJob, FileResult, { keepIcc: boolean }> = {
  ...(exifRemover as ToolDef<FileJob, FileResult, { keepIcc: boolean }>),
  id: "remove-metadata",
  name: "Remove Metadata",
  category: "Images",
  keywords: ["remove image metadata", "strip photo info", "clean picture before sharing", "remove camera details"],
  about:
    "Removes everything hidden in a picture besides the pixels: location, camera, dates, comments, editing software and thumbnails. Nothing is re-compressed, so the picture looks exactly the same. Use Image Metadata first to see what's there.",
  options: { ...exifRemover.options!, defaults: { keepIcc: false } } as ToolDef<
    FileJob,
    FileResult,
    { keepIcc: boolean }
  >["options"],
};
export default def;
