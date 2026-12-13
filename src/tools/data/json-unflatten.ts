import { type ToolDef } from "../../core/types";
import { parseJson, unflatten } from "../_lib/jsonx";

type Opt = { sep: string };

const def: ToolDef<string, string, Opt> = {
  id: "json-unflatten",
  name: "JSON Unflatten",
  category: "Data",
  template: "text",
  keywords: [
    "unflatten json",
    "dot notation to nested json",
    "flat to nested json",
    "expand json keys",
    "key value to json",
  ],
  io: { in: "json", out: "json" },
  platforms: ["windows", "android"],
  about: "Turn flat keys like user.address.city and tags[0] back into nested JSON objects and lists.",
  options: { defaults: { sep: "." }, fields: [{ key: "sep", label: "Separator", type: "text", placeholder: "." }] },
  async run(text, o) {
    if (!text.trim()) return "";
    return JSON.stringify(unflatten(parseJson(text) as never, o.sep || "."), null, 2);
  },
  examples: [
    {
      name: "nested back",
      input: '{"a.b":1,"a.c[0]":2,"a.c[1]":3}',
      expect: '{\n  "a": {\n    "b": 1,\n    "c": [\n      2,\n      3\n    ]\n  }\n}',
    },
    {
      name: "edge: numeric segments make lists",
      input: '{"x.0.y":1}',
      expect: '{\n  "x": [\n    {\n      "y": 1\n    }\n  ]\n}',
    },
    { name: "invalid: a list, not an object", input: "[1]", error: "flat JSON object" },
  ],
};
export default def;
