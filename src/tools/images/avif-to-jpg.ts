import { blobUrl, convertTool, fit, MAX_SIDE, outName, QUALITY, rasterize, type ConvOpt } from "../_lib/convert";

export default convertTool<ConvOpt>({
  id: "avif-to-jpg",
  name: "AVIF to JPG",
  keywords: ["avif to jpg", "convert avif", "open avif image", "avif converter offline"],
  about:
    "Turn AVIF pictures (from websites and newer cameras) into JPG files that open in any app, at full size or shrunk. Transparent parts become white.",
  file: {
    accept: ["image/avif"],
    exts: ["avif"],
    reject: "Not an AVIF picture. Pick a .avif file.",
    noun: ["picture", "pictures"],
    hint: "AVIF pictures. Pick as many as you like.",
  },
  options: {
    defaults: { quality: 90, maxSide: 0 },
    fields: [QUALITY, MAX_SIDE],
  },
  async one(f, o) {
    const url = await blobUrl(f, "image/avif", "picture");
    try {
      const data = await rasterize(url, fit(o.maxSide), { format: "jpg", quality: o.quality });
      return { data, name: outName(f, "jpg"), mime: "image/jpeg" };
    } finally {
      URL.revokeObjectURL(url);
    }
  },
  examples: [
    "an AVIF comes out as JPG at its size (decoded by the webview)",
    "edge: shrinking keeps the shape",
    "invalid: a damaged file is skipped with a clear message",
  ],
});
