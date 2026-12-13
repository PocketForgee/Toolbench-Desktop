// What kind a picked file is, from its MIME type and name: for overviews of many files.
import { extOf } from "./filetype";

export const KINDS = ["Photos", "Videos", "Audio", "Documents", "Archives", "Apps", "Other"] as const;
export type Kind = (typeof KINDS)[number];

const DOCS = new Set([
  "pdf",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "ppt",
  "pptx",
  "odt",
  "ods",
  "odp",
  "txt",
  "md",
  "csv",
  "rtf",
  "epub",
  "json",
  "xml",
  "html",
  "htm",
]);
const ARCH = new Set(["zip", "rar", "7z", "tar", "gz", "tgz", "zst", "bz2", "xz"]);

export function kindOf(name: string, mime: string): Kind {
  const e = extOf(name);
  if (mime.startsWith("image/") || ["heic", "heif", "avif", "dng", "raw", "cr2", "nef"].includes(e)) return "Photos";
  if (mime.startsWith("video/") || ["mkv", "mov", "avi", "3gp"].includes(e)) return "Videos";
  if (mime.startsWith("audio/") || ["mp3", "m4a", "flac", "opus", "ogg", "wav", "aac", "amr"].includes(e))
    return "Audio";
  if (ARCH.has(e) || /zip|rar|7z|tar|gzip/.test(mime)) return "Archives";
  if (e === "apk" || e === "exe" || e === "msi" || e === "xapk") return "Apps";
  if (DOCS.has(e) || mime.startsWith("text/") || /pdf|document|sheet|presentation/.test(mime)) return "Documents";
  return "Other";
}
