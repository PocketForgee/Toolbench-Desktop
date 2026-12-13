import { fmtBytes, fmtInt } from "../../core/format";
import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

const def: ToolDef<FileJob, FileResult> = {
  id: "file-compare",
  name: "File Compare",
  category: "Files",
  template: "file",
  keywords: ["compare files", "are files identical", "same file", "binary compare", "checksum compare", "verify copy"],
  io: { in: "file[]", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Tells whether files are exactly the same, byte for byte, by size and BLAKE2b fingerprint: a backup against the original, or two downloads. For differences inside text, use Text Diff.",
  file: {
    accept: [],
    exts: [],
    reject: "",
    noun: ["file", "files"],
    verb: ["Comparing", "Compare"],
    hint: "Two or more files of any size.",
    hand: "checked on this phone",
    many: true,
  },
  async run(input, _o, ctx) {
    if (input.files.length < 2) throw new ToolError("Pick two files to compare.");
    const r = await runJob("hash-files", input, {}, ctx.signal);
    const rows = JSON.parse(r.text ?? "[]") as { name: string; size: number; hash: string }[];
    const same = rows.length > 1 && rows.every((x) => x.hash === rows[0]!.hash && x.size === rows[0]!.size);
    const lines = rows.map(
      (x) => `${x.name}\n  ${fmtBytes(x.size)} (${fmtInt(x.size)} bytes)\n  BLAKE2b-256 ${x.hash}`,
    );
    const sizes = new Set(rows.map((x) => x.size));
    const verdict = same
      ? rows.length === 2
        ? "Identical: the two files are the same, byte for byte."
        : `Identical: all ${rows.length} files are the same, byte for byte.`
      : sizes.size > 1
        ? "Different: the sizes don't match."
        : "Different: same size, but the contents differ.";
    return { ...r, text: `${verdict}\n\n${lines.join("\n\n")}` };
  },
  examples: [
    {
      name: "two copies are identical (hash-files job; engine test split_and_join_in_any_order checks the hash)",
      input: { files: [] },
    },
    { name: "edge: same size, different bytes", input: { files: [] } },
    { name: "invalid: one file", input: { files: [] }, error: "two files" },
  ],
};
export default def;
