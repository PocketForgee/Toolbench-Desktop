import { type ToolDef } from "../../core/types";
import { parseJson, tree } from "../_lib/jsonx";

const def: ToolDef<string, string, Record<string, never>> = {
  id: "json-viewer",
  name: "JSON Viewer",
  category: "Data",
  template: "text",
  keywords: ["json viewer", "view json tree", "json outline", "explore json", "read json file"],
  io: { in: "json", out: "text" },
  platforms: ["windows", "android"],
  about:
    "See JSON as a tree: every key with its value, and how many items each list and object holds. Open a .json file or paste it.",
  async run(text) {
    if (!text.trim()) return "";
    return tree(parseJson(text));
  },
  examples: [
    {
      name: "tree",
      input: '{"user":{"name":"Ana","tags":["a","b"]},"ok":true}',
      expect:
        '{2 keys}\n├─ user: {2 keys}\n│  ├─ name: "Ana"\n│  └─ tags: [2 items]\n│     ├─ [0]: "a"\n│     └─ [1]: "b"\n└─ ok: true',
    },
    { name: "edge: empty array", input: "[]", expect: "[0 items]" },
    { name: "invalid: broken JSON", input: '{"a":', error: "isn't valid JSON" },
  ],
};
export default def;
