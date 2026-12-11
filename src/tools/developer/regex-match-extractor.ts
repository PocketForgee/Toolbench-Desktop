import { ToolError, type ToolDef } from "../../core/types";
import { compile, matches, RX_DEFAULTS, RX_FIELDS, type RxOpts } from "../_lib/rx";

type Opt = RxOpts & { group: number; unique: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "regex-match-extractor",
  name: "Regex Match Extractor",
  category: "Developer",
  template: "text",
  keywords: ["regex", "extract", "matches", "grep", "capture group", "pull out", "regexp"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  worker: true,
  about: "Lists every match of a pattern, or one capture group of it, one per line.",
  options: {
    defaults: { ...RX_DEFAULTS, group: 0, unique: false },
    fields: [
      ...RX_FIELDS,
      { key: "group", label: "Group", type: "number", min: 0, step: 1, unit: "0 = whole match" },
      { key: "unique", label: "Drop repeats", type: "toggle" },
    ],
  },
  async run(text, o) {
    const re = compile(o);
    if (!re) return "";
    const g = Number.isInteger(o.group) && o.group > 0 ? o.group : 0;
    const all = matches(text, re, 100_000);
    if (all[0] && g >= all[0].length)
      throw new ToolError(`The pattern has ${all[0].length - 1} groups, so there's no group ${g}.`);
    const vals = all.map((m) => m[g] ?? "");
    return (o.unique === true ? [...new Set(vals)] : vals).join("\n");
  },
  examples: [
    {
      name: "emails",
      input: "ana@x.io, bo@y.com; ana@x.io",
      opts: { pattern: "[\\w.]+@[\\w.]+" },
      expect: "ana@x.io\nbo@y.com\nana@x.io",
    },
    {
      name: "edge: one group, unique",
      input: "#a #b #a",
      opts: { pattern: "#(\\w+)", group: 1, unique: true },
      expect: "a\nb",
    },
    { name: "invalid: no such group", input: "abc", opts: { pattern: "b", group: 2 }, error: "no group 2" },
  ],
};
export default def;
