import type { ToolDef } from "../../core/types";

// A studio: src/studios/json/JsonStudio.tsx. Parsing and JSONPath are src/tools/_lib/jsonx.ts, tested through the JSON tools.
const def: ToolDef<null, null, Record<string, never>> = {
  id: "json-studio",
  name: "JSON Studio",
  category: "Data",
  template: "studio",
  studio: () => import("../../studios/json/JsonStudio"),
  keywords: ["json viewer", "json editor", "json tree", "jsonpath", "explore json", "open json file", "api response"],
  io: { in: "none", out: "none" },
  platforms: ["windows", "android"],
  about:
    "Explore JSON as a tree you can fold, or edit it as text with the exact line of any error. Query it with JSONPath, including filters like [?(@.price < 10)], and format, minify or sort the keys. Files up to 10 MB.",
  run: async () => null,
  examples: [
    {
      name: "the sample store: $.books[*].title gives Rain and Rivers (jsonpath-tester tests the same query engine)",
      input: null,
    },
    { name: "edge: a missing comma names line and column (json-validator tests parseJson)", input: null },
    { name: "edge: 10,000 array items open 200 at a time with Show more", input: null },
  ],
};
export default def;
