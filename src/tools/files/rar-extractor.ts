import { extractor } from "../_lib/unpack";

// RAR extraction uses UnRAR's own code (licence allows extracting, not creating): see context/LOG.md.
export default extractor({
  id: "rar-extractor",
  name: "RAR Extractor",
  keywords: ["unrar", "extract rar", "open rar", "rar file", "rar5", "winrar"],
  about:
    "Unpacks .rar archives (RAR4 and RAR5), with their folders, including password-protected ones. Multi-part sets (.part1.rar) aren't supported; single .rar files are.",
  exts: ["rar"],
  accept: ["application/vnd.rar", "application/x-rar-compressed", "application/octet-stream"],
  reject: "Not a RAR. Pick a .rar file.",
  hint: "One or more .rar files.",
  password: true,
  engineTest: "built on UnRAR; checked by hand on the phone",
});
