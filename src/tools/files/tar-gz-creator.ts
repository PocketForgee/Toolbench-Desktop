import { dayOf } from "../../core/format";
import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

const def: ToolDef<FileJob, FileResult> = {
  id: "tar-gz-creator",
  name: "TAR.GZ Creator",
  category: "Files",
  template: "file",
  keywords: ["tar.gz", "tgz", "make tar", "gzip files", "tarball", "linux archive"],
  io: { in: "file[]", out: "archive" },
  platforms: ["windows", "android"],
  about:
    "Packs files into one .tar.gz, the archive Linux and macOS servers expect. ZIP is friendlier for Windows users.",
  file: {
    accept: [],
    exts: [],
    reject: "",
    noun: ["file", "files"],
    verb: ["Packing", "Make .tar.gz"],
    hint: "Any files. Pick as many as you like.",
    hand: "packed on this phone",
    many: true,
  },
  run(input, _o, ctx) {
    return runJob("tar-gz", input, { name: `Toolbench ${dayOf(new Date())}` }, ctx.signal);
  },
  examples: [
    { name: "two files pack and unpack the same (engine test tar_gz_round_trip_and_single_gz)", input: { files: [] } },
    {
      name: "edge: two files with one name become 'a.txt' and 'a (2).txt' (archive::unique_name test)",
      input: { files: [] },
    },
    { name: "invalid: cancel removes the half-made archive (job)", input: { files: [] } },
  ],
};
export default def;
