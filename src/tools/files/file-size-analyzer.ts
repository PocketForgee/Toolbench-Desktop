import { fmtBytes, fmtInt } from "../../core/format";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

const BANDS: [number, string][] = [
  [100 << 10, "under 100 KB"],
  [1 << 20, "100 KB – 1 MB"],
  [10 << 20, "1 – 10 MB"],
  [100 << 20, "10 – 100 MB"],
  [1 << 30, "100 MB – 1 GB"],
  [Infinity, "over 1 GB"],
];

/** The size report for a list of files. */
export function sizeReport(files: { name: string; size: number }[]) {
  const total = files.reduce((s, f) => s + f.size, 0);
  const sorted = [...files].sort((a, b) => b.size - a.size);
  const median = sorted[Math.floor((sorted.length - 1) / 2)]!.size;
  const bands = BANDS.map(([max, label], i) => {
    const min = i ? BANDS[i - 1]![0] : 0;
    const inBand = files.filter((f) => f.size >= min && f.size < max);
    return { label, n: inBand.length, bytes: inBand.reduce((s, f) => s + f.size, 0) };
  }).filter((b) => b.n);
  const top = sorted.slice(0, 10);
  const share = (n: number) => (total ? `${((n / total) * 100).toFixed(1)}%` : "0%");
  const bar = (n: number) => "█".repeat(Math.max(1, Math.round((n / (total || 1)) * 30)));
  return [
    `${fmtInt(files.length)} files, ${fmtBytes(total)} in all. Average ${fmtBytes(total / files.length)}, median ${fmtBytes(median)}.`,
    "",
    "Largest:",
    ...top.map(
      (f, i) =>
        `${String(i + 1).padStart(2)}. ${fmtBytes(f.size).padStart(9)}  ${share(f.size).padStart(6)}  ${f.name}`,
    ),
    "",
    "By size:",
    ...bands.map(
      (b) =>
        `${b.label.padEnd(15)} ${String(b.n).padStart(5)} files  ${fmtBytes(b.bytes).padStart(9)}  ${bar(b.bytes)}`,
    ),
    ...(top.length > 1 && top[0]!.size > total / 2 ? ["", `${top[0]!.name} alone is over half the total.`] : []),
  ].join("\n");
}

const def: ToolDef<FileJob, FileResult> = {
  id: "file-size-analyzer",
  name: "File Size Analyzer",
  category: "Files",
  template: "file",
  keywords: ["file sizes", "biggest files", "what takes space", "storage", "large files", "size breakdown"],
  io: { in: "file[]", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Ranks picked files by size and shows how the space splits by size band, to see what's worth deleting or compressing. Pick a whole folder's files (select all). Files aren't read, only their sizes.",
  file: {
    accept: [],
    exts: [],
    reject: "",
    noun: ["file", "files"],
    verb: ["Measuring", "Analyze"],
    hint: "Pick many files, like everything in Downloads.",
    hand: "measured on this phone",
    many: true,
  },
  async run(input) {
    if (!input.files.length) throw new ToolError("Pick some files.");
    return { outputs: [], errors: [], text: sizeReport(input.files) };
  },
  examples: [
    { name: "files ranked largest first with their share", input: { files: [] } },
    { name: "edge: one huge file is called out", input: { files: [] } },
    { name: "invalid: nothing picked", input: { files: [] }, error: "Pick some files" },
  ],
};
export default def;
