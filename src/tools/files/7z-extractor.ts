import { extractor } from "../_lib/unpack";

export default extractor({
  id: "7z-extractor",
  name: "7z Extractor",
  keywords: ["7zip", "7-zip", "extract 7z", "open 7z", "lzma", "un7z"],
  about:
    "Unpacks .7z archives (LZMA, LZMA2, PPMd, Deflate, BZip2), with their folders, including AES-locked ones when you give the password.",
  exts: ["7z"],
  accept: ["application/x-7z-compressed", "application/octet-stream"],
  reject: "Not a 7z. Pick a .7z file.",
  hint: "One or more .7z files.",
  password: true,
  engineTest: "engine test seven_z_with_lzma2",
});
