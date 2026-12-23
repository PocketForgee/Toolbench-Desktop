// File types on Windows, where the file dialog filters by extension and a picked file comes without a MIME type.
const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  heic: "image/heic",
  heif: "image/heif",
  avif: "image/avif",
  tif: "image/tiff",
  tiff: "image/tiff",
  psd: "image/vnd.adobe.photoshop",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  wav: "audio/wav",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/opus",
  flac: "audio/flac",
  amr: "audio/amr",
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  "3gp": "video/3gpp",
  txt: "text/plain",
  log: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  html: "text/html",
  htm: "text/html",
  xml: "application/xml",
  json: "application/json",
  js: "application/javascript",
  srt: "text/x-subrip",
  vtt: "text/vtt",
  pdf: "application/pdf",
  epub: "application/epub+zip",
  zip: "application/zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};

export const mimeOf = (name: string) =>
  TYPES[(name.split(".").pop() ?? "").toLowerCase()] ?? "application/octet-stream";

/** Extensions for a picker's MIME list. Empty (any file) when one of them has none here: never hide a file that fits. */
export function extsOf(mimes: string[]): string[] {
  const out = new Set<string>();
  for (const m of mimes) {
    const found = m.startsWith(".")
      ? [m.slice(1)]
      : Object.keys(TYPES).filter((e) => (m.endsWith("/*") ? TYPES[e]!.startsWith(m.slice(0, -1)) : TYPES[e] === m));
    if (!found.length) return [];
    for (const e of found) out.add(e);
  }
  return [...out];
}
