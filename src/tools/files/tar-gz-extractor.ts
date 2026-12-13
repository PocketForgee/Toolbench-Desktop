import { extractor } from "../_lib/unpack";

export default extractor({
  id: "tar-gz-extractor",
  name: "TAR / GZ Extractor",
  keywords: ["untar", "tar.gz", "tgz", "gunzip", "extract tar", "zst", "tar.zst"],
  about:
    "Unpacks .tar, .tar.gz/.tgz and .tar.zst archives with their folders, and single .gz or .zst files. Links inside the archive are skipped, so nothing can point outside the folder.",
  exts: ["tar", "gz", "tgz", "zst", "tzst"],
  accept: [
    "application/x-tar",
    "application/gzip",
    "application/x-gzip",
    "application/zstd",
    "application/octet-stream",
  ],
  reject: "Not a TAR or GZ. Pick .tar, .tar.gz, .tgz, .gz or .zst.",
  hint: "One or more .tar, .tar.gz, .tgz, .gz or .zst files.",
  password: false,
  engineTest: "engine test tar_gz_round_trip_and_single_gz",
});
