import type { ToolDef } from "../../core/types";
import { table } from "../_lib/reference";

// Extension → MIME type (IANA registry, plus the de-facto types browsers and servers use).
const RAW = `aac audio/aac AAC audio|abw application/x-abiword AbiWord|apk application/vnd.android.package-archive Android app|arc application/x-freearc Archive
avif image/avif AVIF image|avi video/x-msvideo AVI video|azw application/vnd.amazon.ebook Kindle book|bin application/octet-stream Any binary data
bmp image/bmp Bitmap image|bz2 application/x-bzip2 Bzip2 archive|cbz application/vnd.comicbook+zip Comic book|csh application/x-csh C shell script
css text/css Stylesheet|csv text/csv Comma-separated values|doc application/msword Word (old)|docx application/vnd.openxmlformats-officedocument.wordprocessingml.document Word
eot application/vnd.ms-fontobject Embedded OpenType font|epub application/epub+zip EPUB book|flac audio/flac FLAC audio|gif image/gif GIF image
gz application/gzip Gzip archive|heic image/heic HEIC photo|heif image/heif HEIF image|htm text/html HTML page|html text/html HTML page
ico image/vnd.microsoft.icon Icon|ics text/calendar Calendar event|jar application/java-archive Java archive|jpeg image/jpeg JPEG image|jpg image/jpeg JPEG image
js text/javascript JavaScript|json application/json JSON|jsonld application/ld+json JSON-LD|jxl image/jxl JPEG XL image|md text/markdown Markdown
mid audio/midi MIDI|midi audio/midi MIDI|mjs text/javascript JavaScript module|mkv video/x-matroska Matroska video|mov video/quicktime QuickTime video
mp3 audio/mpeg MP3 audio|mp4 video/mp4 MP4 video|m4a audio/mp4 M4A audio|m4v video/mp4 MP4 video|mpeg video/mpeg MPEG video|odp application/vnd.oasis.opendocument.presentation OpenDocument slides
ods application/vnd.oasis.opendocument.spreadsheet OpenDocument sheet|odt application/vnd.oasis.opendocument.text OpenDocument text|oga audio/ogg Ogg audio|ogg audio/ogg Ogg audio
ogv video/ogg Ogg video|opus audio/opus Opus audio|otf font/otf OpenType font|parquet application/vnd.apache.parquet Parquet data|pdf application/pdf PDF
php application/x-httpd-php PHP|png image/png PNG image|ppt application/vnd.ms-powerpoint PowerPoint (old)|pptx application/vnd.openxmlformats-officedocument.presentationml.presentation PowerPoint
py text/x-python Python|rar application/vnd.rar RAR archive|rtf application/rtf Rich text|sh application/x-sh Shell script|sql application/sql SQL
svg image/svg+xml SVG image|tar application/x-tar Tar archive|tif image/tiff TIFF image|tiff image/tiff TIFF image|toml application/toml TOML
ts video/mp2t MPEG transport stream (not TypeScript)|tsv text/tab-separated-values Tab-separated values|ttf font/ttf TrueType font|txt text/plain Plain text
vcf text/vcard Contact card|wasm application/wasm WebAssembly|wav audio/wav WAV audio|weba audio/webm WebM audio|webm video/webm WebM video
webmanifest application/manifest+json Web app manifest|webp image/webp WebP image|woff font/woff WOFF font|woff2 font/woff2 WOFF2 font|xhtml application/xhtml+xml XHTML
xls application/vnd.ms-excel Excel (old)|xlsx application/vnd.openxmlformats-officedocument.spreadsheetml.sheet Excel|xml application/xml XML|yaml application/yaml YAML|yml application/yaml YAML
zip application/zip ZIP archive|7z application/x-7z-compressed 7-Zip archive|3gp video/3gpp 3GPP video|srt application/x-subrip Subtitles (SRT)|vtt text/vtt Subtitles (WebVTT)
eml message/rfc822 Email message|msg application/vnd.ms-outlook Outlook message|ps application/postscript PostScript|dmg application/x-apple-diskimage macOS disk image
exe application/vnd.microsoft.portable-executable Windows program|msi application/x-msi Windows installer|deb application/vnd.debian.binary-package Debian package|iso application/x-iso9660-image Disc image
gpx application/gpx+xml GPS track|kml application/vnd.google-earth.kml+xml Google Earth|geojson application/geo+json GeoJSON|pem application/x-pem-file PEM certificate or key
crt application/x-x509-ca-cert Certificate|p12 application/x-pkcs12 PKCS#12 key bundle|sqlite application/vnd.sqlite3 SQLite database|psd image/vnd.adobe.photoshop Photoshop
ai application/postscript Illustrator|dwg image/vnd.dwg AutoCAD drawing|glb model/gltf-binary 3D model (glTF binary)|gltf model/gltf+json 3D model (glTF)|stl model/stl 3D print model`;

const ROWS: string[][] = RAW.split(/[|\n]/).map((r) => {
  const [ext, mime, ...d] = r.trim().split(" ");
  return [`.${ext}`, mime!, d.join(" ")];
});

const def: ToolDef<string, string> = {
  id: "mime-type-lookup",
  name: "MIME Type Lookup",
  category: "Developer",
  template: "text",
  keywords: ["mime type", "content type", "file extension", "media type", "mime lookup", "application/octet-stream"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "The Content-Type for a file extension, or the extensions for a MIME type. Type several at once: png .webp application/json.",
  async run(q) {
    const terms = q
      .toLowerCase()
      .split(/[\s,]+/)
      .filter(Boolean);
    if (!terms.length) return table(ROWS, ["Extension", "MIME type", "What it is"]);
    const hits = ROWS.filter((r) =>
      terms.some((t) => {
        const ext = t.replace(/^.*\./, "");
        return t.includes("/")
          ? r[1] === t || (t.endsWith("/*") && r[1]!.startsWith(t.slice(0, -1)))
          : r[0] === `.${ext}` || r[2]!.toLowerCase().includes(t);
      }),
    );
    if (!hits.length)
      return `No match for “${q.trim().slice(0, 40)}”. Unknown files are usually sent as application/octet-stream.`;
    return table(hits, ["Extension", "MIME type", "What it is"]);
  },
  examples: [
    {
      name: "extensions",
      input: "png .webp report.pdf",
      expect:
        "Extension  MIME type        What it is\n.pdf       application/pdf  PDF\n.png       image/png        PNG image\n.webp      image/webp       WebP image",
    },
    {
      name: "edge: from a MIME type",
      input: "application/yaml",
      expect: (s) => s.includes(".yaml") && s.includes(".yml") && s.split("\n").length === 3,
    },
    { name: "edge: unknown", input: ".xyzq", expect: (s) => s.includes("application/octet-stream") },
  ],
};
export default def;
