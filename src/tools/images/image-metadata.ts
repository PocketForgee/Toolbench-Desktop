import { memFile, readAll } from "../../core/bytes";
import type { ByteFile, ToolDef } from "../../core/types";
import { describe, sampleJpeg } from "../security/exif-viewer";
import { imageSize } from "../_lib/imgsize";
import { pngHead, sizeStats } from "./image-dimensions";

/** Size and format first, then everything the EXIF viewer reads (camera, settings, dates, location). */
export function metadata(b: Uint8Array): string {
  const head = imageSize(b) ? sizeStats(b, b.length).map((s) => `${s.label}: ${s.value}`) : [];
  let exif: string;
  try {
    exif = describe(b);
  } catch {
    exif = "No camera details (EXIF) in this file.";
  }
  return [...head, "", exif.replace(/^Format: .*\n/, "")].join("\n").trim();
}

const def: ToolDef<ByteFile, string, Record<string, never>> = {
  id: "image-metadata",
  name: "Image Metadata",
  category: "Images",
  template: "inspect",
  keywords: ["image metadata", "photo info", "picture properties", "camera settings of photo", "when was photo taken"],
  io: { in: "none", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Everything a picture file says about itself: size, format and colour, then camera, lens, settings, dates, location and software when the photo carries them. To strip them, use Remove Metadata.",
  inspect: {
    accept: ["image/*"],
    exts: ["jpg", "jpeg", "png", "webp", "gif", "bmp", "tif", "tiff", "ico", "avif", "heic", "heif"],
    hint: "A photo or picture.",
  },
  async run(f) {
    return metadata(await readAll(f, 64 << 20, "picture"));
  },
  examples: [
    {
      name: "a camera JPEG: camera and settings after the size",
      input: memFile("IMG_0001.jpg", sampleJpeg(true)),
      expect: (s) => s.includes("Camera: Canon EOS R6") && s.includes("Shutter: 1/250 s"),
    },
    {
      name: "edge: a PNG with no EXIF still gives its size",
      input: memFile("shot.png", pngHead(1080, 2400)),
      expect: (s) => s.startsWith("Size: 1,080 × 2,400 px") && s.includes("Shape: portrait"),
    },
    {
      name: "invalid: random bytes say so instead of failing",
      input: memFile("x.jpg", "not really a jpeg"),
      expect: (s) => s.length > 0 && !s.startsWith("Size:"),
    },
  ],
};
export default def;
