import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = {
  pattern: string;
  find: string;
  replace: string;
  case: "keep" | "lower" | "upper" | "title" | "slug";
  start: number;
  pad: number;
};

const split = (n: string) => {
  const i = n.lastIndexOf(".");
  return i > 0 ? [n.slice(0, i), n.slice(i)] : [n, ""];
};

/** New names for files: pattern with {name}, {n} and {date}, then find/replace and case. Extensions stay. */
export function renamed(names: string[], o: Opt, today = new Date()): string[] {
  const date = today.toISOString().slice(0, 10);
  const pattern = o.pattern.trim() || "{name}";
  if (names.length > 1 && !/\{(name|n)\}/.test(pattern))
    throw new ToolError("With several files, the pattern needs {name} or {n} so the names differ.");
  return names.map((full, i) => {
    const [base, ext] = split(full);
    let s = pattern
      .replaceAll("{name}", base!)
      .replaceAll("{n}", String(o.start + i).padStart(o.pad, "0"))
      .replaceAll("{date}", date);
    if (o.find) s = s.split(o.find).join(o.replace);
    if (o.case === "lower") s = s.toLowerCase();
    if (o.case === "upper") s = s.toUpperCase();
    if (o.case === "title")
      s = s.toLowerCase().replace(/(^|[\s_-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase());
    if (o.case === "slug")
      s = s
        .normalize("NFKD")
        .replace(/\p{M}/gu, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
    s = [...s]
      .map((c) => (c < " " || '\\/:*?"<>|'.includes(c) ? "_" : c))
      .join("")
      .trim();
    if (!s) throw new ToolError(`"${full}" would get an empty name.`);
    return s + ext!.toLowerCase();
  });
}

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "batch-rename",
  name: "Batch Rename",
  category: "Files",
  template: "file",
  keywords: ["rename files", "bulk rename", "rename photos", "number files", "file names", "replace in names"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Renames many files at once with a pattern ({name}, {n} for a number, {date}), find and replace, and case. Android doesn't let apps rename other apps' files, so it saves renamed copies to Downloads; the order you pick is the numbering order.",
  file: {
    accept: [],
    exts: [],
    reject: "",
    noun: ["file", "files"],
    verb: ["Renaming", "Rename"],
    hint: "Any files. Number them in the order shown.",
    hand: "renamed on this phone",
    many: true,
    ordered: true,
  },
  options: {
    defaults: { pattern: "{name}", find: "", replace: "", case: "keep", start: 1, pad: 2 },
    fields: [
      {
        key: "pattern",
        label: "New name",
        type: "text",
        placeholder: "Trip {n}",
        hint: "{name} old name · {n} number · {date} today",
      },
      { key: "find", label: "Find", type: "text" },
      { key: "replace", label: "Replace with", type: "text", when: (o) => Boolean(o.find) },
      {
        key: "case",
        label: "Case",
        type: "select",
        choices: [
          ["keep", "Keep"],
          ["lower", "lower case"],
          ["upper", "UPPER CASE"],
          ["title", "Title Case"],
          ["slug", "web-safe-slug"],
        ],
      },
      { key: "start", label: "First number", type: "number", min: 0, max: 1000000 },
      { key: "pad", label: "Digits", type: "number", min: 1, max: 8 },
    ],
  },
  async run(input, o, ctx) {
    const names = renamed(
      input.files.map((f) => f.name),
      {
        ...o,
        start: Math.max(0, Math.round(Number(o.start) || 0)),
        pad: Math.min(8, Math.max(1, Math.round(Number(o.pad) || 1))),
      },
    );
    const r = await runJob("copy-as", input, { names }, ctx.signal);
    return {
      ...r,
      text: input.files
        .map((f, i) => `${f.name}  →  ${r.outputs.find((x) => x.index === i)?.name ?? names[i]}`)
        .join("\n"),
    };
  },
  examples: [
    { name: "IMG_001.JPG, IMG_002.JPG → Trip 01.jpg, Trip 02.jpg (renamed() is plain code)", input: { files: [] } },
    { name: "edge: two names that end up the same become 'a.jpg' and 'a (2).jpg'", input: { files: [] } },
    { name: "invalid: a pattern without {name} or {n} for several files", input: { files: [] } },
  ],
};
export default def;
