import type { FileJob, FileResult, ToolDef } from "../../core/types";
import { listArchives } from "../_lib/unpack";

type Opt = { password: string };

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "archive-browser",
  name: "Archive Browser",
  category: "Files",
  template: "file",
  keywords: [
    "list zip",
    "peek archive",
    "zip contents",
    "what's in this zip",
    "rar contents",
    "7z contents",
    "tar list",
  ],
  io: { in: "file[]", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Shows what's inside a ZIP, RAR, 7z, TAR or TAR.GZ as a folder outline with sizes, without unpacking anything, so you can check an archive before you extract it.",
  file: {
    accept: [],
    exts: ["zip", "rar", "7z", "tar", "gz", "tgz", "zst", "tzst", "jar", "apk", "epub", "docx", "xlsx", "pptx"],
    reject: "Not an archive. Pick ZIP, RAR, 7z, TAR or TAR.GZ.",
    noun: ["archive", "archives"],
    verb: ["Reading", "Look inside"],
    hint: "ZIP, RAR, 7z, TAR, TAR.GZ. Nothing is extracted.",
    hand: "read on this phone",
  },
  options: {
    defaults: { password: "" },
    fields: [{ key: "password", label: "Password (7z with hidden names)", type: "text", secret: true }],
  },
  run(input, o, ctx) {
    return listArchives(input, o?.password ?? "", ctx.signal);
  },
  examples: [
    {
      name: "a ZIP lists its files with sizes and the lock (engine test zip_with_folders_and_aes_password)",
      input: { files: [] },
    },
    {
      name: "edge: a .tgz lists without unpacking (engine test tar_gz_round_trip_and_single_gz)",
      input: { files: [] },
    },
    { name: "invalid: a text file isn't an archive (engine test not_an_archive_and_damaged)", input: { files: [] } },
  ],
};
export default def;
