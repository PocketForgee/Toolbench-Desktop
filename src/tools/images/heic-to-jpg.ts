import { convertTool, MAX_SIDE, nativeConvert, QUALITY, type ConvOpt } from "../_lib/convert";

export default convertTool<ConvOpt>({
  id: "heic-to-jpg",
  name: "HEIC to JPG",
  keywords: ["heic to jpg", "iphone photo to jpg", "convert heif", "open heic on android"],
  about:
    "Turn iPhone HEIC/HEIF photos into JPG files that open everywhere, upright and at full size or shrunk. Uses your phone's own decoder (Android 9 or later), so nothing is uploaded.",
  file: {
    accept: ["image/heic", "image/heif"],
    exts: ["heic", "heif", "hif"],
    reject: "Not a HEIC photo. Pick a .heic or .heif file.",
    noun: ["photo", "photos"],
    hint: "HEIC or HEIF photos, from an iPhone or a recent Android camera.",
  },
  options: {
    defaults: { quality: 90, maxSide: 0 },
    fields: [QUALITY, MAX_SIDE],
  },
  one: (f, o) => nativeConvert(f, "jpg", o),
  examples: [
    "an iPhone photo comes out upright as JPG (Android's decoder)",
    "edge: shrinking keeps the shape",
    "invalid: a file that isn't HEIC is skipped with a clear message",
  ],
});
