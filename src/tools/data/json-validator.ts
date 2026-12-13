import { type ToolDef } from "../../core/types";
import { isObj, parseJson, type Json } from "../_lib/jsonx";

function depth(v: Json): number {
  if (Array.isArray(v)) return 1 + Math.max(0, ...v.map(depth));
  if (isObj(v)) return 1 + Math.max(0, ...Object.values(v).map(depth));
  return 0;
}
function count(v: Json): number {
  if (Array.isArray(v)) return 1 + v.reduce((n: number, x) => n + count(x), 0);
  if (isObj(v)) return 1 + Object.values(v).reduce((n: number, x) => n + count(x), 0);
  return 1;
}
const kind = (v: Json) =>
  Array.isArray(v)
    ? `an array of ${v.length}`
    : isObj(v)
      ? `an object with ${Object.keys(v).length} keys`
      : v === null
        ? "null"
        : `a ${typeof v}`;

const def: ToolDef<string, string, Record<string, never>> = {
  id: "json-validator",
  name: "JSON Validator",
  category: "Data",
  template: "text",
  keywords: ["validate json", "json checker", "is my json valid", "json lint", "find json error"],
  io: { in: "json", out: "text" },
  platforms: ["windows", "android"],
  about:
    "Check that JSON is valid. If it isn't, see the line and column of the first mistake and why; if it is, see what it holds and how deep it goes.",
  async run(text) {
    if (!text.trim()) return "";
    const v = parseJson(text, "This text");
    const dup = /"([^"\\]*)"\s*:/g;
    const keys = [...text.matchAll(dup)].length;
    return [`Valid JSON: ${kind(v)}.`, `Depth ${depth(v)}, ${count(v)} values in all, ${keys} keys.`].join("\n");
  },
  examples: [
    {
      name: "valid object",
      input: '{"a":[1,{"b":null}]}',
      expect: "Valid JSON: an object with 1 keys.\nDepth 3, 5 values in all, 2 keys.",
    },
    { name: "edge: a bare string is valid JSON", input: '"hi"', expect: (o) => o.startsWith("Valid JSON: a string") },
    { name: "invalid: points at the line", input: '{\n  "a": 1\n  "b": 2\n}', error: "line 3" },
  ],
};
export default def;
