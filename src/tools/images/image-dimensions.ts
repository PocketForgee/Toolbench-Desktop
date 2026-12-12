import { memFile } from "../../core/bytes";
import { fmtBytes } from "../../core/format";
import { ToolError, type ByteFile, type Stat, type ToolDef } from "../../core/types";
import { readMeta } from "../_lib/exif";
import { imageSize, ratioText } from "../_lib/imgsize";

/** Width × height as shown (EXIF orientation 5–8 turns a JPEG sideways). */
export function sizeStats(b: Uint8Array, fileSize: number): Stat[] {
  const s = imageSize(b);
  if (!s)
    throw new ToolError(
      "Not a picture this tool can read. Pick JPG, PNG, WebP, GIF, BMP, TIFF, ICO, AVIF, HEIC or SVG.",
    );
  if (!s.width || !s.height) throw new ToolError(`This ${s.format} doesn't say its size in its header.`);
  let { width: w, height: h } = s;
  let turned = false;
  if (s.format.startsWith("JPEG")) {
    try {
      const o = readMeta(b).ifd0.get("Orientation");
      if (typeof o === "number" && o >= 5 && o <= 8) [w, h, turned] = [h, w, true];
    } catch {
      /* no readable EXIF: shown as stored */
    }
  }
  const mp = (w * h) / 1e6;
  const inch = (px: number, dpi: number) => px / dpi;
  const out: Stat[] = [
    { label: "Size", value: `${w.toLocaleString("en")} × ${h.toLocaleString("en")} px` },
    {
      label: "Megapixels",
      value: mp < 0.1 ? `${(w * h).toLocaleString("en")} pixels` : `${mp.toFixed(mp < 10 ? 2 : 1)} MP`,
    },
    { label: "Aspect ratio", value: ratioText(w, h) },
    { label: "Shape", value: w === h ? "square" : w > h ? "landscape" : "portrait" },
    { label: "Format", value: s.format + (s.animated ? ", animated" : "") },
  ];
  if (s.depth) out.push({ label: "Colour", value: s.depth });
  if (fileSize > 0) out.push({ label: "File size", value: fmtBytes(fileSize) });
  if (!s.format.startsWith("SVG"))
    for (const dpi of [300, 150])
      out.push({
        label: `Print at ${dpi} dpi`,
        value: `${inch(w, dpi).toFixed(1)} × ${inch(h, dpi).toFixed(1)} in (${(inch(w, dpi) * 2.54).toFixed(1)} × ${(inch(h, dpi) * 2.54).toFixed(1)} cm)`,
      });
  if (turned)
    out.push({
      label: "Note",
      value: `Stored as ${s.width} × ${s.height}; the camera's rotation tag turns it upright.`,
    });
  return out;
}

/** The first bytes of a PNG: signature and IHDR. */
export const pngHead = (w: number, h: number) =>
  new Uint8Array([
    0x89,
    0x50,
    0x4e,
    0x47,
    13,
    10,
    26,
    10,
    0,
    0,
    0,
    13,
    73,
    72,
    68,
    82,
    ...[w, h].flatMap((v) => [v >>> 24, (v >> 16) & 255, (v >> 8) & 255, v & 255]),
    8,
    6,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
  ]);
const gifHead = (w: number, h: number) =>
  new Uint8Array([71, 73, 70, 56, 57, 97, w & 255, w >> 8, h & 255, h >> 8, 0, 0, 0, 0x3b]);

const def: ToolDef<ByteFile, Stat[], Record<string, never>> = {
  id: "image-dimensions",
  name: "Image Dimensions",
  category: "Images",
  template: "inspect",
  keywords: ["image size in pixels", "photo resolution", "picture width height", "megapixels", "aspect ratio of image"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Shows a picture's width and height in pixels, megapixels, aspect ratio, format and how big it prints, read from the file's header in an instant.",
  inspect: {
    accept: ["image/*"],
    exts: ["jpg", "jpeg", "png", "webp", "gif", "bmp", "tif", "tiff", "ico", "avif", "heic", "heif", "svg"],
    hint: "Any picture: JPG, PNG, WebP, GIF, BMP, TIFF, ICO, AVIF, HEIC or SVG.",
  },
  async run(f) {
    // Headers sit in the first bytes, but a JPEG's size can follow a large EXIF thumbnail.
    const b = await f.read(0, Math.min(f.size, 1 << 20));
    return sizeStats(b, f.size);
  },
  examples: [
    {
      name: "a 4000 × 3000 PNG",
      input: memFile("photo.png", pngHead(4000, 3000)),
      expect: (s) =>
        s[0]!.value === "4,000 × 3,000 px" &&
        s[1]!.value === "12.0 MP" &&
        s[2]!.value === "4:3" &&
        s[5]!.value === "8-bit RGBA",
    },
    {
      name: "edge: an odd ratio is matched to the nearest common one",
      input: memFile("wide.gif", gifHead(1921, 1080)),
      expect: (s) => s[2]!.value.startsWith("≈ 16:9") && s[4]!.value === "GIF",
    },
    {
      name: "invalid: a text file is refused",
      input: memFile("notes.txt", "hello there, not a picture"),
      error: "Not a picture",
    },
  ],
};
export default def;
