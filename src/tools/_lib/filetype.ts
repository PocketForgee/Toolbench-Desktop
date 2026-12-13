// What a file really is, from its first bytes (a "magic number"), whatever its name says.

export interface FileKind {
  /** "PNG image" */
  type: string;
  /** The usual extension, without the dot. */
  ext: string;
  mime: string;
  family: "image" | "audio" | "video" | "document" | "archive" | "code" | "text" | "font" | "app" | "data" | "unknown";
}

const k = (type: string, ext: string, mime: string, family: FileKind["family"]): FileKind => ({
  type,
  ext,
  mime,
  family,
});

/** Which kind of ZIP: Office, OpenDocument, EPUB, APK, JAR or a plain ZIP, from the names in its first entries. */
function zipKind(b: Uint8Array): FileKind {
  const names = new TextDecoder("latin1").decode(b.subarray(0, 65536));
  // ODF and EPUB store "mimetype" first, uncompressed, right after the 30-byte local header.
  const mt = names.slice(30, 38) === "mimetype" ? names.slice(38, 118) : "";
  if (mt.includes("application/epub+zip")) return k("EPUB e-book", "epub", "application/epub+zip", "document");
  if (mt.includes("opendocument.text"))
    return k("OpenDocument text", "odt", "application/vnd.oasis.opendocument.text", "document");
  if (mt.includes("opendocument.spreadsheet"))
    return k("OpenDocument spreadsheet", "ods", "application/vnd.oasis.opendocument.spreadsheet", "document");
  if (mt.includes("opendocument.presentation"))
    return k("OpenDocument presentation", "odp", "application/vnd.oasis.opendocument.presentation", "document");
  if (names.includes("word/"))
    return k(
      "Word document",
      "docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "document",
    );
  if (names.includes("xl/"))
    return k("Excel workbook", "xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "document");
  if (names.includes("ppt/"))
    return k(
      "PowerPoint presentation",
      "pptx",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "document",
    );
  if (names.includes("[Content_Types].xml"))
    return k("Office Open XML document", "docx", "application/octet-stream", "document");
  if (names.includes("AndroidManifest.xml") || names.includes("classes.dex"))
    return k("Android app (APK)", "apk", "application/vnd.android.package-archive", "app");
  if (names.includes("META-INF/MANIFEST.MF")) return k("Java archive (JAR)", "jar", "application/java-archive", "app");
  return k("ZIP archive", "zip", "application/zip", "archive");
}

/** The file's kind from its first bytes (give at least 4 KB; 64 KB tells ZIP-based formats apart). */
export function detect(b: Uint8Array): FileKind {
  const hex = (o: number, n: number) => [...b.subarray(o, o + n)].map((x) => x.toString(16).padStart(2, "0")).join("");
  const ascii = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
  const brand = ascii(8, 4);
  const rules: [boolean, () => FileKind][] = [
    [hex(0, 3) === "ffd8ff", () => k("JPEG image", "jpg", "image/jpeg", "image")],
    [hex(0, 8) === "89504e470d0a1a0a", () => k("PNG image", "png", "image/png", "image")],
    [ascii(0, 4) === "GIF8", () => k("GIF image", "gif", "image/gif", "image")],
    [ascii(0, 4) === "RIFF" && brand === "WEBP", () => k("WebP image", "webp", "image/webp", "image")],
    [ascii(0, 2) === "BM" && b.length > 14, () => k("BMP image", "bmp", "image/bmp", "image")],
    [hex(0, 4) === "49492a00" || hex(0, 4) === "4d4d002a", () => k("TIFF image", "tif", "image/tiff", "image")],
    [hex(0, 4) === "00000100", () => k("Windows icon", "ico", "image/x-icon", "image")],
    [
      ascii(4, 4) === "ftyp" && /^(heic|heix|mif1|msf1|hevc)/.test(brand),
      () => k("HEIC photo", "heic", "image/heic", "image"),
    ],
    [ascii(4, 4) === "ftyp" && /^avi[fs]/.test(brand), () => k("AVIF image", "avif", "image/avif", "image")],
    [ascii(4, 4) === "ftyp" && /^(M4A |M4B )/.test(brand), () => k("M4A audio", "m4a", "audio/mp4", "audio")],
    [ascii(4, 4) === "ftyp" && /^qt/.test(brand), () => k("QuickTime video", "mov", "video/quicktime", "video")],
    [ascii(4, 4) === "ftyp" && /^3g/.test(brand), () => k("3GP video", "3gp", "video/3gpp", "video")],
    [ascii(4, 4) === "ftyp", () => k("MP4 video", "mp4", "video/mp4", "video")],
    [ascii(0, 4) === "RIFF" && brand === "WAVE", () => k("WAV audio", "wav", "audio/wav", "audio")],
    [ascii(0, 4) === "RIFF" && brand === "AVI ", () => k("AVI video", "avi", "video/x-msvideo", "video")],
    [hex(0, 4) === "1a45dfa3" && ascii(0, 64).includes("webm"), () => k("WebM video", "webm", "video/webm", "video")],
    [hex(0, 4) === "1a45dfa3", () => k("Matroska video", "mkv", "video/x-matroska", "video")],
    [
      ascii(0, 3) === "ID3" || (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0 && ((b[1] ?? 0) & 0x06) !== 0),
      () => k("MP3 audio", "mp3", "audio/mpeg", "audio"),
    ],
    [ascii(0, 4) === "fLaC", () => k("FLAC audio", "flac", "audio/flac", "audio")],
    [
      ascii(0, 4) === "OggS" && ascii(28, 8).startsWith("OpusHead"),
      () => k("Opus audio", "opus", "audio/ogg", "audio"),
    ],
    [ascii(0, 4) === "OggS", () => k("Ogg audio", "ogg", "audio/ogg", "audio")],
    [ascii(0, 4) === "MThd", () => k("MIDI music", "mid", "audio/midi", "audio")],
    [ascii(0, 5) === "%PDF-", () => k(`PDF document (version ${ascii(5, 3)})`, "pdf", "application/pdf", "document")],
    [hex(0, 4) === "504b0304" || hex(0, 4) === "504b0506", () => zipKind(b)],
    [hex(0, 6) === "377abcaf271c", () => k("7-Zip archive", "7z", "application/x-7z-compressed", "archive")],
    [ascii(0, 7) === "Rar!\x1a\x07\x01", () => k("RAR 5 archive", "rar", "application/vnd.rar", "archive")],
    [ascii(0, 6) === "Rar!\x1a\x07", () => k("RAR archive", "rar", "application/vnd.rar", "archive")],
    [hex(0, 2) === "1f8b", () => k("gzip compressed file", "gz", "application/gzip", "archive")],
    [hex(0, 3) === "425a68", () => k("bzip2 compressed file", "bz2", "application/x-bzip2", "archive")],
    [hex(0, 6) === "fd377a585a00", () => k("xz compressed file", "xz", "application/x-xz", "archive")],
    [hex(0, 4) === "28b52ffd", () => k("Zstandard compressed file", "zst", "application/zstd", "archive")],
    [ascii(257, 5) === "ustar", () => k("TAR archive", "tar", "application/x-tar", "archive")],
    [
      ascii(0, 7) === "!<arch>",
      () => k("Unix archive (.deb, .a)", "deb", "application/vnd.debian.binary-package", "archive"),
    ],
    [
      hex(0, 4) === "d0cf11e0",
      () => k("Old Office document (DOC, XLS, PPT or MSI)", "doc", "application/msword", "document"),
    ],
    [ascii(0, 5) === "{\\rtf", () => k("Rich Text document", "rtf", "application/rtf", "document")],
    [ascii(0, 16) === "SQLite format 3\0", () => k("SQLite database", "sqlite", "application/vnd.sqlite3", "data")],
    [ascii(0, 4) === "PAR1", () => k("Parquet table", "parquet", "application/vnd.apache.parquet", "data")],
    [hex(0, 4) === "7f454c46", () => k("Linux/Android program (ELF)", "so", "application/x-elf", "app")],
    [
      ascii(0, 2) === "MZ",
      () => k("Windows program (EXE or DLL)", "exe", "application/vnd.microsoft.portable-executable", "app"),
    ],
    [hex(0, 4) === "cafebabe", () => k("Java class or macOS program", "class", "application/java-vm", "app")],
    [
      ["feedface", "feedfacf", "cefaedfe", "cffaedfe"].includes(hex(0, 4)),
      () => k("macOS program (Mach-O)", "macho", "application/x-mach-binary", "app"),
    ],
    [ascii(0, 4) === "dex\n", () => k("Android code (DEX)", "dex", "application/octet-stream", "app")],
    [hex(0, 4) === "0061736d", () => k("WebAssembly", "wasm", "application/wasm", "app")],
    [hex(0, 4) === "00010000" || ascii(0, 4) === "true", () => k("TrueType font", "ttf", "font/ttf", "font")],
    [ascii(0, 4) === "OTTO", () => k("OpenType font", "otf", "font/otf", "font")],
    [ascii(0, 4) === "wOFF", () => k("WOFF font", "woff", "font/woff", "font")],
    [ascii(0, 4) === "wOF2", () => k("WOFF2 font", "woff2", "font/woff2", "font")],
    [ascii(0, 4) === "8BPS", () => k("Photoshop image", "psd", "image/vnd.adobe.photoshop", "image")],
    [ascii(0, 11) === "BEGIN:VCARD", () => k("Contact card", "vcf", "text/vcard", "text")],
    [ascii(0, 15) === "BEGIN:VCALENDAR", () => k("Calendar file", "ics", "text/calendar", "text")],
    [ascii(0, 27) === "-----BEGIN PGP PUBLIC KEY BL", () => k("PGP key", "asc", "application/pgp-keys", "text")],
    [ascii(0, 11) === "-----BEGIN ", () => k("PEM key or certificate", "pem", "application/x-pem-file", "text")],
  ];
  const hit = rules.find(([ok]) => ok);
  if (hit) return hit[1]();
  return textKind(b);
}

/** Text files have no signature: guess from the content. */
function textKind(b: Uint8Array): FileKind {
  if (!b.length) return k("Empty file", "", "application/octet-stream", "unknown");
  const utf16 = (b[0] === 0xff && b[1] === 0xfe) || (b[0] === 0xfe && b[1] === 0xff);
  if (!utf16 && !isText(b)) return k("Binary data (no known signature)", "bin", "application/octet-stream", "unknown");
  const s = (utf16 ? new TextDecoder(b[0] === 0xff ? "utf-16le" : "utf-16be") : new TextDecoder())
    .decode(b.subarray(0, 8192))
    .replace(/^\uFEFF/, "")
    .trimStart();
  if (/^<\?xml[^>]*>\s*(<!--[\s\S]*?-->\s*)*<svg/i.test(s) || /^<svg[\s>]/i.test(s))
    return k("SVG image", "svg", "image/svg+xml", "image");
  if (/^<!doctype html|^<html[\s>]/i.test(s)) return k("Web page (HTML)", "html", "text/html", "code");
  if (/^<\?xml/.test(s)) return k("XML", "xml", "text/xml", "data");
  if (/^#!/.test(s)) return k("Script", "sh", "text/x-shellscript", "code");
  if (/^[[{]/.test(s)) {
    try {
      JSON.parse(new TextDecoder().decode(b));
      return k("JSON", "json", "application/json", "data");
    } catch {
      if (/^\{\s*"/.test(s)) return k("JSON (cut off or with errors)", "json", "application/json", "data");
    }
  }
  const lines = s
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(0, 20);
  const commas = lines.map((l) => l.split(",").length);
  if (lines.length > 1 && commas[0]! > 1 && commas.every((c) => c === commas[0]))
    return k("CSV table", "csv", "text/csv", "data");
  const tabs = lines.map((l) => l.split("\t").length);
  if (lines.length > 1 && tabs[0]! > 1 && tabs.every((c) => c === tabs[0]))
    return k("TSV table", "tsv", "text/tab-separated-values", "data");
  if (/^(#{1,6} |---\n)/m.test(s.slice(0, 400))) return k("Markdown text", "md", "text/markdown", "text");
  return k(utf16 ? "Plain text (UTF-16)" : "Plain text", "txt", "text/plain", "text");
}

/** Mostly printable UTF-8 (a cut character at the end is fine). */
export function isText(b: Uint8Array): boolean {
  const head = b.subarray(0, 8192);
  let bad = 0;
  for (const x of head) if (x === 0 || (x < 9 && x !== 0) || (x > 13 && x < 32 && x !== 27)) bad++;
  if (bad > head.length / 100) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(
      head.length === b.length ? head : head.subarray(0, lastBoundary(head)),
    );
    return true;
  } catch {
    return false;
  }
}

/** Where a UTF-8 sequence that the slice cut through starts. */
function lastBoundary(b: Uint8Array) {
  let i = b.length;
  for (let n = 0; n < 4 && i > 0; n++) {
    const x = b[i - 1]!;
    if ((x & 0xc0) !== 0x80) return x >= 0xc0 ? i - 1 : b.length;
    i--;
  }
  return b.length;
}

/** The extension of a file name, lower case, without the dot. */
export const extOf = (name: string) => (/\.([^./\\]+)$/.exec(name)?.[1] ?? "").toLowerCase();

/** Extensions that are the same kind as the one detected. */
const SAME: Record<string, string[]> = {
  jpg: ["jpeg", "jpe", "jfif"],
  tif: ["tiff"],
  mp4: ["m4v", "mp4v"],
  m4a: ["m4b", "aac", "mp4"],
  heic: ["heif", "hif"],
  mkv: ["mka", "mk3d"],
  ogg: ["oga", "ogv"],
  opus: ["ogg"],
  gz: ["tgz", "gzip"],
  doc: ["xls", "ppt", "msi", "pps", "dot", "xlt", "pot", "msg"],
  docx: ["docm", "dotx", "xlsx", "pptx"],
  xlsx: ["xlsm", "xltx"],
  pptx: ["pptm", "ppsx", "potx"],
  zip: ["cbz", "xpi", "crx", "whl", "nupkg", "kmz", "aar", "ipa", "appx", "vsix", "sketch", "3mf"],
  so: ["elf", "o", "bin", "out"],
  exe: ["dll", "sys", "ocx", "scr", "cpl", "efi"],
  sqlite: ["db", "sqlite3", "db3"],
  mid: ["midi"],
  txt: [
    "text",
    "log",
    "ini",
    "cfg",
    "conf",
    "md",
    "csv",
    "tsv",
    "srt",
    "vtt",
    "json",
    "xml",
    "yaml",
    "yml",
    "toml",
    "env",
    "js",
    "ts",
    "py",
    "java",
    "kt",
    "c",
    "h",
    "cpp",
    "rs",
    "go",
    "css",
    "sql",
    "sh",
    "bat",
    "ps1",
  ],
  json: ["geojson", "webmanifest", "map", "jsonc", "ipynb"],
  xml: ["xsd", "xsl", "rss", "atom", "plist", "gpx", "kml", "xaml", "csproj", "svg"],
  html: ["htm", "xhtml"],
  csv: ["txt"],
  md: ["markdown", "txt"],
  pem: ["crt", "cer", "key", "csr", "pub"],
  jar: ["zip", "war", "ear"],
  apk: ["zip", "aab", "xapk"],
  ttf: ["ttc"],
};

/** Does the name's extension fit the detected kind? */
export function extFits(name: string, kind: FileKind): boolean {
  const e = extOf(name);
  if (!kind.ext || kind.family === "unknown") return true;
  return (
    e === kind.ext || (SAME[kind.ext] ?? []).includes(e) || (kind.family === "text" && (SAME.txt ?? []).includes(e))
  );
}
