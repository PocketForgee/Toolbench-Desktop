import type { ToolDef } from "../../core/types";
import { parseJson, sortKeys } from "../_lib/jsonx";

type Opt = { indent: "2" | "4" | "tab"; sort: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "json-formatter",
  name: "JSON Formatter",
  category: "Data",
  template: "text",
  keywords: ["json formatter", "pretty print json", "beautify json", "format json", "indent json"],
  io: { in: "json", out: "json" },
  platforms: ["windows", "android"],
  about:
    "Lay JSON out neatly with 2 or 4 spaces or tabs, and optionally sort the keys. A mistake is pointed out by line and column.",
  options: {
    defaults: { indent: "2", sort: false },
    fields: [
      {
        key: "indent",
        label: "Indent",
        type: "segmented",
        choices: [
          ["2", "2 spaces"],
          ["4", "4 spaces"],
          ["tab", "Tab"],
        ],
      },
      { key: "sort", label: "Sort keys A to Z", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const v = parseJson(text);
    return JSON.stringify(o.sort ? sortKeys(v) : v, null, o.indent === "tab" ? "\t" : Number(o.indent));
  },
  examples: [
    { name: "pretty print", input: '{"b":1,"a":[1,2]}', expect: '{\n  "b": 1,\n  "a": [\n    1,\n    2\n  ]\n}' },
    {
      name: "edge: sorted, tabs",
      input: '{"b":1,"a":{"d":0,"c":0}}',
      opts: { sort: true, indent: "tab" },
      expect: '{\n\t"a": {\n\t\t"c": 0,\n\t\t"d": 0\n\t},\n\t"b": 1\n}',
    },
    { name: "invalid: a trailing comma", input: '{"a": 1,}', error: "isn't valid JSON" },
  ],
};
export default def;
