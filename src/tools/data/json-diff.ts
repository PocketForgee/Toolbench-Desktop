import type { ToolDef } from "../../core/types";
import { jsonDiff, parseJson } from "../_lib/jsonx";

type Opt = { other: string };
const show = (v: unknown) => {
  const s = JSON.stringify(v);
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
};

const def: ToolDef<string, string, Opt> = {
  id: "json-diff",
  name: "JSON Diff",
  category: "Data",
  template: "text",
  keywords: ["json diff", "compare json", "json difference", "what changed in json", "compare two json files"],
  io: { in: "json", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Compare two JSON documents by meaning, not by text: key order and spacing don't count. Each change is listed by its path: added, removed or changed from one value to another.",
  options: {
    defaults: { other: "" },
    fields: [
      {
        key: "other",
        label: "Second JSON",
        type: "text",
        multiline: true,
        placeholder: "Paste the JSON to compare with",
      },
    ],
  },
  async run(text, o) {
    if (!text.trim() || !o.other.trim()) return "";
    const ch = jsonDiff(parseJson(text, "The first JSON"), parseJson(o.other, "The second JSON"));
    if (!ch.length) return "No differences.";
    const lines = ch.map((c) =>
      c.op === "+"
        ? `+ ${c.path}: ${show(c.to)}`
        : c.op === "-"
          ? `- ${c.path}: ${show(c.from)}`
          : `~ ${c.path}: ${show(c.from)} → ${show(c.to)}`,
    );
    return `${ch.length} ${ch.length === 1 ? "difference" : "differences"}\n${lines.join("\n")}`;
  },
  examples: [
    {
      name: "changes by path",
      input: '{"a":1,"b":[1,2],"c":"x"}',
      opts: { other: '{"a":2,"b":[1],"d":true,"c":"x"}' },
      expect: "3 differences\n~ $.a: 1 → 2\n- $.b[1]: 2\n+ $.d: true",
    },
    {
      name: "edge: key order doesn't count",
      input: '{"a":1,"b":2}',
      opts: { other: '{"b":2,"a":1}' },
      expect: "No differences.",
    },
    { name: "invalid: second isn't JSON", input: "{}", opts: { other: "{x" }, error: "The second JSON isn't valid" },
  ],
};
export default def;
