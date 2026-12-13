import { type ToolDef } from "../../core/types";
import { parseJson, query } from "../_lib/jsonx";

type Opt = { path: string; show: "values" | "paths" };

const def: ToolDef<string, string, Opt> = {
  id: "jsonpath-tester",
  name: "JSONPath Tester",
  category: "Data",
  template: "text",
  keywords: ["jsonpath", "jsonpath tester", "query json", "json path expression", "filter json array"],
  io: { in: "json", out: "json" },
  platforms: ["windows", "android"],
  about:
    "Try a JSONPath on your JSON and see every match with its path. Supports $, .key, ['key'], [0], [-1], [*], .., [0,2], [1:3] and filters like [?(@.price < 10 && @.tag == 'new')].",
  options: {
    defaults: { path: "$..*", show: "values" },
    fields: [
      { key: "path", label: "JSONPath", type: "text", placeholder: "$.store.book[?(@.price < 10)].title" },
      {
        key: "show",
        label: "Show",
        type: "segmented",
        choices: [
          ["values", "Values"],
          ["paths", "Paths and values"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim() || !o.path.trim()) return "";
    const hits = query(o.path, parseJson(text));
    if (!hits.length) return "No matches.";
    return o.show === "paths"
      ? hits.map((h) => `${h.path} = ${JSON.stringify(h.value)}`).join("\n")
      : JSON.stringify(
          hits.map((h) => h.value),
          null,
          2,
        );
  },
  examples: [
    {
      name: "filter",
      input: '{"books":[{"t":"A","p":8},{"t":"B","p":12},{"t":"C","p":5}]}',
      opts: { path: "$.books[?(@.p < 10)].t", show: "paths" },
      expect: '$.books[0].t = "A"\n$.books[2].t = "C"',
    },
    {
      name: "edge: deep scan and slice",
      input: '{"a":{"x":1},"b":[{"x":2},{"x":3},{"x":4}]}',
      opts: { path: "$..x" },
      expect: "[\n  1,\n  2,\n  3,\n  4\n]",
    },
    { name: "invalid: path without $", input: "{}", opts: { path: "a.b" }, error: "starts with \\$" },
  ],
};
export default def;
