import { fmtBytes, fmtInt } from "../../core/format";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";
import { extOf } from "../_lib/filetype";
import { KINDS, kindOf } from "../_lib/kinds";

/** Counts and sizes by kind and by extension. */
export function overview(files: { name: string; size: number; mime: string }[]) {
  const total = files.reduce((s, f) => s + f.size, 0);
  const kinds = KINDS.map((k) => {
    const of = files.filter((f) => kindOf(f.name, f.mime) === k);
    return { k, n: of.length, bytes: of.reduce((s, f) => s + f.size, 0) };
  }).filter((x) => x.n);
  const exts = new Map<string, { n: number; bytes: number }>();
  for (const f of files) {
    const e = extOf(f.name) || "(none)";
    const x = exts.get(e) ?? { n: 0, bytes: 0 };
    exts.set(e, { n: x.n + 1, bytes: x.bytes + f.size });
  }
  const byExt = [...exts].sort((a, b) => b[1].bytes - a[1].bytes || b[1].n - a[1].n);
  const names = new Map<string, number>();
  for (const f of files) names.set(f.name.toLowerCase(), (names.get(f.name.toLowerCase()) ?? 0) + 1);
  const twice = [...names].filter(([, n]) => n > 1).length;
  return [
    `${fmtInt(files.length)} files, ${fmtBytes(total)}.`,
    "",
    ...kinds.map((x) => `${x.k.padEnd(10)} ${String(x.n).padStart(5)}  ${fmtBytes(x.bytes).padStart(9)}`),
    "",
    "By extension:",
    ...byExt
      .slice(0, 15)
      .map(([e, x]) => `.${e}`.padEnd(10) + ` ${String(x.n).padStart(5)}  ${fmtBytes(x.bytes).padStart(9)}`),
    ...(byExt.length > 15 ? [`…and ${byExt.length - 15} more extensions`] : []),
    ...(twice ? ["", `${twice} ${twice === 1 ? "name appears" : "names appear"} more than once.`] : []),
  ].join("\n");
}

const def: ToolDef<FileJob, FileResult> = {
  id: "folder-overview",
  name: "Folder Overview",
  category: "Files",
  template: "file",
  keywords: ["folder contents", "what's in this folder", "file types", "count files", "folder summary", "extensions"],
  io: { in: "file[]", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Sums up a folder: how many photos, videos, documents, archives and other files it holds, their sizes, and which extensions take the most space. Pick all the folder's files (select all in the picker).",
  file: {
    accept: [],
    exts: [],
    reject: "",
    noun: ["file", "files"],
    verb: ["Counting", "Overview"],
    hint: "Open the folder in the picker and select all.",
    hand: "counted on this phone",
    many: true,
  },
  async run(input) {
    if (!input.files.length) throw new ToolError("Pick some files.");
    return { outputs: [], errors: [], text: overview(input.files) };
  },
  examples: [
    { name: "photos, documents and archives counted with sizes", input: { files: [] } },
    { name: "edge: files with no extension are grouped as (none)", input: { files: [] } },
    { name: "invalid: nothing picked", input: { files: [] }, error: "Pick some files" },
  ],
};
export default def;
