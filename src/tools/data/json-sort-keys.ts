import type { ToolDef } from "../../core/types";
import { parseJson, sortKeys } from "../_lib/jsonx";

type Opt = { arrays: boolean; indent: boolean };

const def: ToolDef<string, string, Opt> = {
  id: "json-sort-keys",
  name: "JSON Sort Keys",
  category: "Data",
  template: "text",
  keywords: ["sort json keys", "alphabetize json", "order json keys", "canonical json", "json key order"],
  io: { in: "json", out: "json" },
  platforms: ["windows", "android"],
  about:
    "Put every object's keys in A to Z order, all the way down, so two JSON files can be compared line by line. Arrays keep their order unless you ask.",
  options: {
    defaults: { arrays: false, indent: true },
    fields: [
      { key: "arrays", label: "Sort array items too", type: "toggle" },
      { key: "indent", label: "Pretty print", type: "toggle" },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    return JSON.stringify(sortKeys(parseJson(text), o.arrays), null, o.indent ? 2 : 0);
  },
  examples: [
    {
      name: "nested keys",
      input: '{"z":1,"a":{"y":2,"b":3}}',
      opts: { indent: false },
      expect: '{"a":{"b":3,"y":2},"z":1}',
    },
    {
      name: "edge: arrays sorted on request",
      input: "[3,1,2]",
      opts: { indent: false, arrays: true },
      expect: "[1,2,3]",
    },
    { name: "invalid: not JSON", input: "{a:1}", error: "isn't valid JSON" },
  ],
};
export default def;
