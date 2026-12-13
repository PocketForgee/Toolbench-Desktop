import { blobUrl, convertTool, fit, MAX_SIDE, outName, rasterize, type ConvOpt } from "../_lib/convert";

export default convertTool<ConvOpt>({
  id: "avif-to-png",
  name: "AVIF to PNG",
  keywords: ["avif to png", "convert avif", "open avif image", "avif converter offline"],
  about:
    "Turn AVIF pictures (from websites and newer cameras) into PNG files that open in any app, at full size or shrunk. Transparency is kept.",
  file: {
    accept: ["image/avif"],
    exts: ["avif"],
    reject: "Not an AVIF picture. Pick a .avif file.",
    noun: ["picture", "pictures"],
    hint: "AVIF pictures. Pick as many as you like.",
  },
  options: {
    defaults: { quality: 90, maxSide: 0 },
    fields: [MAX_SIDE],
  },
  async one(f, o) {
    const url = await blobUrl(f, "image/avif", "picture");
    try {
      const data = await rasterize(url, fit(o.maxSide), { format: "png", quality: o.quality });
      return { data, name: outName(f, "png"), mime: "image/png" };
    } finally {
      URL.revokeObjectURL(url);
    }
  },
  examples: [
    "an AVIF comes out as PNG at its size (decoded by the webview)",
    "edge: shrinking keeps the shape",
    "invalid: a damaged file is skipped with a clear message",
  ],
});
