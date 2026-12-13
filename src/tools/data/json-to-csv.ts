import { ToolError, type ToolDef } from "../../core/types";
import { flatten, isObj, parseJson, type Json } from "../_lib/jsonx";
import { writeCsv } from "../_lib/table";

type Opt = { delim: "," | ";" | "\t"; lists: "join" | "columns" };

/** The records in a JSON document: an array, the first array inside an object, or one object. */
export function records(v: Json): Json[] {
  if (Array.isArray(v)) return v;
  if (isObj(v)) {
    const inner = Object.values(v).find(Array.isArray);
    return inner ?? [v];
  }
  throw new ToolError('Give a JSON array of objects, like [{"name": "Ana"}].');
}

/** JSON records as rows under the union of their keys, nested keys as a.b. */
export function toRows(items: Json[], lists: Opt["lists"]): string[][] {
  const flat = items.map((x) => {
    if (!isObj(x)) return { value: x };
    if (lists === "columns") return flatten(x);
    const pre: { [k: string]: Json } = {};
    const walk = (o: { [k: string]: Json }, path: string) => {
      for (const [k, v] of Object.entries(o)) {
        const p = path ? `${path}.${k}` : k;
        if (isObj(v) && Object.keys(v).length) walk(v, p);
        else
          pre[p] =
            Array.isArray(v) && v.every((y) => !isObj(y) && !Array.isArray(y))
              ? v.map((y) => (y === null ? "" : String(y))).join("; ")
              : v;
      }
    };
    walk(x, "");
    return pre;
  });
  const head: string[] = [];
  const seen = new Set<string>();
  for (const f of flat)
    for (const k of Object.keys(f))
      if (!seen.has(k)) {
        seen.add(k);
        head.push(k);
      }
  const show = (v: Json | undefined) =>
    v === undefined || v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return [head, ...flat.map((f) => head.map((k) => show(f[k])))];
}

const def: ToolDef<string, string, Opt> = {
  id: "json-to-csv",
  name: "JSON to CSV",
  category: "Data",
  template: "converter",
  keywords: ["json to csv", "convert json", "json to spreadsheet", "json to excel", "flatten json table"],
  io: { in: "json", out: "csv" },
  platforms: ["windows", "android"],
  about:
    "Turn a JSON list of objects into a CSV table. Every key becomes a column (rows missing a key get an empty cell), nested objects become columns like address.city, and lists of values are joined with semicolons or spread over columns.",
  options: {
    defaults: { delim: ",", lists: "join" },
    fields: [
      {
        key: "delim",
        label: "Separator",
        type: "segmented",
        choices: [
          [",", "Comma"],
          [";", "Semicolon"],
          ["\t", "Tab"],
        ],
      },
      {
        key: "lists",
        label: "Lists",
        type: "segmented",
        choices: [
          ["join", "Joined with ;"],
          ["columns", "One column each"],
        ],
      },
    ],
  },
  async run(text, o) {
    if (!text.trim()) return "";
    const rows = toRows(records(parseJson(text)), o.lists);
    return writeCsv(rows, [",", ";", "\t"].includes(o.delim) ? o.delim : ",");
  },
  examples: [
    {
      name: "nested and missing keys",
      input: '[{"name":"Ana","address":{"city":"Pune"},"tags":["a","b"]},{"name":"Ravi, Jr","age":30}]',
      expect: 'name,address.city,tags,age\nAna,Pune,a; b,\n"Ravi, Jr",,,30',
    },
    { name: "edge: an object holding the list", input: '{"data":[{"a":1},{"a":2}]}', expect: "a\n1\n2" },
    { name: "invalid: a bare number", input: "42", error: "JSON array of objects" },
  ],
};
export default def;
