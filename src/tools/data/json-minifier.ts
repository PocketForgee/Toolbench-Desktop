import type { ToolDef } from "../../core/types";
import { parseJson } from "../_lib/jsonx";

const def: ToolDef<string, string, Record<string, never>> = {
  id: "json-minifier",
  name: "JSON Minifier",
  category: "Data",
  template: "text",
  keywords: ["minify json", "compact json", "json one line", "remove whitespace json", "shrink json"],
  io: { in: "json", out: "json" },
  platforms: ["windows", "android"],
  about: "Squeeze JSON onto one line with every space outside strings removed, and see how much smaller it got.",
  async run(text) {
    if (!text.trim()) return "";
    return JSON.stringify(parseJson(text));
  },
  examples: [
    { name: "one line", input: '{\n  "a": [1, 2],\n  "b": "x y"\n}', expect: '{"a":[1,2],"b":"x y"}' },
    { name: "edge: unicode stays as it is", input: '{ "city" : "Kraków" }', expect: '{"city":"Kraków"}' },
    { name: "invalid: single quotes", input: "{'a': 1}", error: "isn't valid JSON" },
  ],
};
export default def;
