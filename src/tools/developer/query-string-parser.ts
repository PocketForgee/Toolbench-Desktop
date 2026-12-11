import type { ToolDef } from "../../core/types";

type Opt = { format: "json" | "lines" };

const def: ToolDef<string, string, Opt> = {
  id: "query-string-parser",
  name: "Query String Parser",
  category: "Developer",
  template: "text",
  keywords: ["query string", "parse query", "url params", "search params", "decode query", "form urlencoded"],
  io: { in: "text", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Decodes a query string or a whole link into its parameters, as JSON or as lines. Repeated keys become a list; + is a space, as in forms.",
  options: {
    defaults: { format: "json" },
    fields: [
      {
        key: "format",
        label: "Show as",
        type: "segmented",
        choices: [
          ["json", "JSON"],
          ["lines", "key = value"],
        ],
      },
    ],
  },
  async run(text, o) {
    let q = text.trim();
    if (!q) return "";
    const at = q.indexOf("?");
    if (at >= 0) q = q.slice(at + 1);
    q = q.replace(/#.*$/s, "");
    const params = new URLSearchParams(q);
    if (o.format === "lines") return [...params].map(([k, v]) => `${k} = ${v}`).join("\n");
    // No prototype, so a "__proto__" key is stored like any other.
    const obj: Record<string, string | string[]> = Object.create(null) as Record<string, string | string[]>;
    for (const [k, v] of params) {
      const had = obj[k];
      obj[k] = had === undefined ? v : Array.isArray(had) ? [...had, v] : [had, v];
    }
    return JSON.stringify(obj, null, 2);
  },
  examples: [
    {
      name: "a search link",
      input: "https://x.io/s?q=cold+brew&tag=a&tag=b%26c&empty=#top",
      expect: '{\n  "q": "cold brew",\n  "tag": [\n    "a",\n    "b&c"\n  ],\n  "empty": ""\n}',
    },
    { name: "edge: lines", input: "a=1&b=%E2%9C%93", opts: { format: "lines" }, expect: "a = 1\nb = ✓" },
    { name: "edge: __proto__ is just a key", input: "__proto__=x", expect: '{\n  "__proto__": "x"\n}' },
  ],
};
export default def;
