import { dayOf } from "../../core/format";
import { runJob } from "../../core/jobs";
import type { FileJob, FileResult, ToolDef } from "../../core/types";

// The work is Rust (crates/engine/src/archive.rs); tested by `cargo test -p engine`.
const def: ToolDef<FileJob, FileResult> = {
  id: "zip-creator",
  name: "ZIP Creator",
  category: "Files",
  template: "file",
  keywords: ["zip", "archive", "compress", "pack", "bundle", "folder", "files"],
  io: { in: "file[]", out: "archive" },
  platforms: ["windows", "android"],
  about: "Pack files into one .zip to send or keep.",
  file: {
    accept: [],
    exts: [],
    reject: "",
    noun: ["file", "files"],
    verb: ["Packing", "Zip"],
    hint: "Any files. Pick as many as you like.",
    hand: "packed on this phone",
    many: true,
  },
  run(input, _opts, ctx) {
    return runJob("zip-creator", input, { name: `Toolbench ${dayOf(new Date())}` }, ctx.signal);
  },
  examples: [
    { name: "three files round-trip through the ZIP (engine test)", input: { files: [] } },
    {
      name: "edge: two files named the same become 'a.txt' and 'a (2).txt'; paths are stripped (engine test)",
      input: { files: [] },
    },
    {
      name: "edge: photos are stored, text is deflated; cancel removes the half-made ZIP (engine test)",
      input: { files: [] },
    },
  ],
};
export default def;
