import { extractor } from "../_lib/unpack";

export default extractor({
  id: "zip-extractor",
  name: "ZIP Extractor",
  keywords: ["unzip", "extract zip", "open zip", "zip file", "decompress", "password zip"],
  about:
    "Unpacks .zip files with their folders, including ones locked with a password (AES or the older ZipCrypto). Archives that try to write outside their folder, or that would swell to fill the phone, are refused.",
  exts: ["zip", "cbz", "jar", "apk", "epub", "docx", "xlsx", "pptx", "odt"],
  accept: ["application/zip", "application/x-zip-compressed", "application/octet-stream"],
  reject: "Not a ZIP. Pick a .zip file.",
  hint: "One or more .zip files.",
  password: true,
  engineTest: "engine test zip_with_folders_and_aes_password",
});
