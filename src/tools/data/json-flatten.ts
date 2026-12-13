import { type ToolDef } from "../../core/types";
import { flatten, parseJson } from "../_lib/jsonx";

type Opt = { sep: string; arrays: "brackets" | "dots" };

const def: ToolDef<string, string, Opt> = {
  id: "json-flatten",
  name: "JSON Flatten",
  category: "Data",
  template: "text",
  keywords: ["flatten json", "nested json to flat", "json dot notation", "json to key value", "flat json keys"],
  io: { in: "json", out: "json" },
  platforms: ["windows", "android"],
  about:
    "Turn nested JSON into one level of keys like user.address.city and tags[0], ready for a spreadsheet or a settings file. JSON Unflatten puts it back.",
  options: {
    defaults: { sep: ".", arrays: "brackets" },
    fields: [
      { key: "sep", label: "Separator", type: "text", placeholder: "." },
      {
        key: "arrays",
        label: "List items as",
        type: "segmented",
        choices: [
          ["brackets", "tags[0]"],
          ["dots", "tags.0"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    return JSON.stringify(flatten(parseJson(text), o.sep || ".", o.arrays), null, 2);
  },
  examples: [
    { name: "nested", input: '{"a":{"b":1,"c":[2,3]}}', expect: '{\n  "a.b": 1,\n  "a.c[0]": 2,\n  "a.c[1]": 3\n}' },
    {
      name: "edge: dots for lists, empty object kept",
      input: '{"x":[{"y":1}],"e":{}}',
      opts: { arrays: "dots" },
      expect: '{\n  "x.0.y": 1,\n  "e": {}\n}',
    },
    { name: "invalid: not JSON", input: "[1,", error: "isn't valid JSON" },
  ],
};
export default def;
