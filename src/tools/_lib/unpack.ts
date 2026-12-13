// Archive tools share one engine job ("unpack" in src-tauri/src/jobs.rs → crates/engine/src/unpack.rs).
import { fmtBytes, fmtInt } from "../../core/format";
import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = { password: string };

export interface Entry {
  path: string;
  size: number;
  packed: number;
  dir: boolean;
  encrypted: boolean;
}

/** A listing as an indented outline with sizes and a total. */
export function outline(name: string, entries: Entry[]) {
  const files = entries.filter((e) => !e.dir);
  const total = files.reduce((s, e) => s + e.size, 0);
  const locked = files.some((e) => e.encrypted);
  const lines = [
    `${name}: ${fmtInt(files.length)} ${files.length === 1 ? "file" : "files"}, ${fmtBytes(total)} unpacked${locked ? ", locked with a password" : ""}`,
    "",
  ];
  const shown = new Set<string>();
  for (const e of [...entries].sort((a, b) => a.path.localeCompare(b.path))) {
    const parts = e.path.replace(/\\/g, "/").replace(/\/$/, "").split("/");
    for (let i = 0; i < parts.length - 1; i++) {
      const dir = parts.slice(0, i + 1).join("/");
      if (!shown.has(dir)) {
        shown.add(dir);
        lines.push(`${"  ".repeat(i)}${parts[i]}/`);
      }
    }
    if (e.dir) {
      const dir = parts.join("/");
      if (!shown.has(dir)) {
        shown.add(dir);
        lines.push(`${"  ".repeat(parts.length - 1)}${parts.at(-1)}/`);
      }
      continue;
    }
    lines.push(
      `${"  ".repeat(parts.length - 1)}${parts.at(-1)}  ${e.size || !e.packed ? fmtBytes(e.size) : "size unknown"}${e.encrypted ? "  (locked)" : ""}`,
    );
  }
  return lines.join("\n");
}

export async function listArchives(input: FileJob, password: string, signal: AbortSignal): Promise<FileResult> {
  const r = await runJob("unpack", input, { mode: "list", password }, signal);
  const lists = JSON.parse(r.text ?? "[]") as { name: string; entries: Entry[] }[];
  return { ...r, text: lists.map((l) => outline(l.name, l.entries)).join("\n\n") };
}

/** An extractor tool for some archive kinds. */
export function extractor(d: {
  id: string;
  name: string;
  keywords: string[];
  about: string;
  exts: string[];
  accept: string[];
  reject: string;
  hint: string;
  password: boolean;
  engineTest: string;
}): ToolDef<FileJob, FileResult, Opt> {
  return {
    id: d.id,
    name: d.name,
    category: "Files",
    template: "file",
    keywords: d.keywords,
    io: { in: "file[]", out: "file[]" },
    platforms: ["windows", "android"],
    about: d.about,
    file: {
      accept: d.accept,
      exts: d.exts,
      reject: d.reject,
      noun: ["archive", "archives"],
      verb: ["Extracting", "Extract"],
      hint: d.hint,
      hand: "unpacked on this phone",
    },
    options: d.password
      ? {
          defaults: { password: "" },
          fields: [{ key: "password", label: "Password (if it has one)", type: "text", secret: true }],
        }
      : undefined,
    async run(input, o, ctx) {
      const r = await runJob("unpack", input, { mode: "extract", password: o?.password ?? "" }, ctx.signal);
      if (!r.outputs.length && r.errors.length) throw new ToolError(r.errors[0]![1]);
      const folders = [...new Set(r.outputs.map((f) => f.name.split("/")[0]))];
      return {
        ...r,
        text: `${fmtInt(r.outputs.length)} ${r.outputs.length === 1 ? "file" : "files"} unpacked. Save puts them in Downloads/${folders.join(", Downloads/")}, folders kept.`,
      };
    },
    examples: [
      { name: `files and folders come out as they went in (${d.engineTest})`, input: { files: [] } },
      {
        name: "edge: a path that climbs out of the folder (../) stops the whole archive (engine test zip_slip_is_refused_and_nothing_is_written)",
        input: { files: [] },
      },
      {
        name: "invalid: a zip bomb is refused before anything is written (engine test zip_bomb_is_refused)",
        input: { files: [] },
      },
    ],
  };
}
