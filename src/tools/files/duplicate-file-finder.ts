import { fmtBytes, fmtInt } from "../../core/format";
import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

interface Hashed {
  name: string;
  size: number;
  hash: string;
}

/** Groups of identical files (same size and BLAKE2b hash), biggest waste first. */
export function groups(rows: Hashed[]) {
  const by = new Map<string, Hashed[]>();
  for (const r of rows) by.set(`${r.size}:${r.hash}`, [...(by.get(`${r.size}:${r.hash}`) ?? []), r]);
  return [...by.values()]
    .filter((g) => g.length > 1)
    .sort((a, b) => b[0]!.size * (b.length - 1) - a[0]!.size * (a.length - 1));
}

const def: ToolDef<FileJob, FileResult> = {
  id: "duplicate-file-finder",
  name: "Duplicate File Finder",
  category: "Files",
  template: "file",
  keywords: ["duplicate files", "same file twice", "free space", "identical photos", "find copies", "dedupe"],
  io: { in: "file[]", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Finds files that are exact copies, byte for byte, whatever their names, and how much space the extra copies take. Pick a whole folder's files (select all in the picker). Nothing is deleted; it tells you which to remove.",
  file: {
    accept: [],
    exts: [],
    reject: "",
    noun: ["file", "files"],
    verb: ["Comparing", "Find duplicates"],
    hint: "Pick many files, like all the photos in a folder.",
    hand: "checked on this phone",
    many: true,
  },
  async run(input, _o, ctx) {
    if (input.files.length < 2) throw new ToolError("Pick at least two files.");
    // Only files that share a size can be copies; the rest aren't read at all.
    const sizes = new Map<number, number>();
    for (const f of input.files) sizes.set(f.size, (sizes.get(f.size) ?? 0) + 1);
    const maybe = input.files.filter((f) => (sizes.get(f.size) ?? 0) > 1);
    const rows: Hashed[] = maybe.length
      ? JSON.parse((await runJob("hash-files", { ...input, files: maybe }, {}, ctx.signal)).text ?? "[]")
      : [];
    const g = groups(rows);
    const waste = g.reduce((s, x) => s + x[0]!.size * (x.length - 1), 0);
    const text = g.length
      ? [
          `${fmtInt(g.length)} ${g.length === 1 ? "set" : "sets"} of copies; deleting the extras frees ${fmtBytes(waste)}.`,
          ...g.map(
            (x, i) =>
              `\n${i + 1}. ${fmtBytes(x[0]!.size)} × ${x.length}\n   keep: ${x[0]!.name}\n${x
                .slice(1)
                .map((f) => `   copy: ${f.name}`)
                .join("\n")}`,
          ),
        ].join("\n")
      : `No copies among ${fmtInt(input.files.length)} files.`;
    return { outputs: [], errors: [], text };
  },
  examples: [
    {
      name: "two copies under different names are one set (hash-files job; groups() is plain code)",
      input: { files: [] },
    },
    { name: "edge: files of different sizes are never read", input: { files: [] } },
    { name: "invalid: one file", input: { files: [] }, error: "at least two" },
  ],
};
export default def;
