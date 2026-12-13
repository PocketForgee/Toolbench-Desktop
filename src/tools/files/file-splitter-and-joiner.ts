import { runJob } from "../../core/jobs";
import { ToolError, type FileJob, type FileResult, type ToolDef } from "../../core/types";

type Opt = { mode: "split" | "join"; size: number; custom: number };

const MB = 1 << 20;

const def: ToolDef<FileJob, FileResult, Opt> = {
  id: "file-splitter-and-joiner",
  name: "File Splitter & Joiner",
  category: "Files",
  template: "file",
  keywords: ["split file", "join file", "file parts", "001", "email size limit", "chunk file", "combine parts"],
  io: { in: "file[]", out: "file[]" },
  platforms: ["windows", "android"],
  about:
    "Cuts a big file into parts (name.001, name.002…) that fit an email or upload limit, and joins the parts back into the original. 7-Zip and HJSplit read the same parts.",
  file: {
    accept: [],
    exts: [],
    reject: "",
    noun: ["file", "files"],
    verb: ["Working", "Go"],
    hint: "To split: one file. To join: all its parts (.001, .002…).",
    hand: "done on this phone",
    many: true,
  },
  options: {
    defaults: { mode: "split", size: 25, custom: 100 },
    fields: [
      {
        key: "mode",
        label: "Do",
        type: "segmented",
        choices: [
          ["split", "Split"],
          ["join", "Join parts"],
        ],
      },
      {
        key: "size",
        label: "Part size",
        type: "chips",
        choices: [
          [10, "10 MB"],
          [20, "20 MB (Gmail)"],
          [25, "25 MB"],
          [100, "100 MB"],
          [700, "700 MB"],
          [0, "Other"],
        ],
        when: (o) => o.mode !== "join",
      },
      {
        key: "custom",
        label: "Part size",
        type: "number",
        min: 1,
        max: 100000,
        unit: "MB",
        when: (o) => o.mode !== "join" && o.size === 0,
      },
    ],
  },
  run(input, o, ctx) {
    if (o.mode === "join") {
      if (input.files.length < 2) return Promise.reject(new ToolError("Pick all the parts: .001, .002 and so on."));
      return runJob("split-file", input, { mode: "join" }, ctx.signal);
    }
    if (input.files.length !== 1) return Promise.reject(new ToolError("Pick one file to split."));
    const mb = Number(o.size) || Number(o.custom);
    if (!(mb > 0)) return Promise.reject(new ToolError("Choose a part size."));
    return runJob("split-file", input, { mode: "split", part: Math.round(mb * MB) }, ctx.signal);
  },
  examples: [
    {
      name: "5000 bytes in 2048-byte parts make .001–.003 and join back exactly (engine test split_and_join_in_any_order)",
      input: { files: [] },
    },
    { name: "edge: parts picked out of order still join right (engine test)", input: { files: [] } },
    { name: "invalid: a missing part is named (engine test)", input: { files: [] } },
  ],
};
export default def;
